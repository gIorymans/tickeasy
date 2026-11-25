package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.ticketing.model.dto.CheckinResult;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.SyncedScanResult;
import com.tickeasy.ticketing.model.dto.event.TicketCheckedInPayload;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.CheckinScanRepository;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.CheckinPrivacyUtil;
import com.tickeasy.ticketing.service.DynamicQrVerifier;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Transactional persistence boundary for online check-ins and offline batch scans. Never calls gRPC
 * or Redis inside a database transaction.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class CheckinPersistenceService {

  public static final String EVENT_TYPE_TICKET_CHECKED_IN = "TICKET_CHECKED_IN";
  private static final String AGGREGATE_TYPE_TICKET = "TICKET";

  private final TicketRepository ticketRepository;
  private final CheckinScanRepository checkinScanRepository;
  private final DynamicQrVerifier dynamicQrVerifier;
  private final OutboxWriter outboxWriter;

  /** Outcome of a single online check-in transaction. */
  public record OnlineScanOutcome(CheckinScanResponse response, boolean newlyCheckedIn) {}

  /** Outcome of a single offline batch item transaction. */
  public record OfflineScanOutcome(SyncedScanResult result, boolean newlyCheckedIn) {}

  /** Records one online scan atomically, honoring {@code scanId} idempotency. */
  @Transactional
  public OnlineScanOutcome recordOnlineScan(
      UUID staffAccountId,
      UUID scanId,
      UUID eventId,
      SessionSchedule session,
      CheckinScan.Method method,
      String rawQrPayload,
      UUID manualTicketId,
      Instant scannedAt,
      Instant serverNow) {
    Optional<CheckinScan> existing = checkinScanRepository.findById(scanId);
    if (existing.isPresent()) {
      return new OnlineScanOutcome(toExistingOnlineResponse(existing.get()), false);
    }

    ResolvedTarget target = resolveTarget(method, rawQrPayload, manualTicketId);
    if (!target.validInput()) {
      log.info("Online scan {} rejected as INVALID: malformed payload", scanId);
      return new OnlineScanOutcome(invalidOnlineResponse(scanId), false);
    }

    Optional<Ticket> found = ticketRepository.findById(target.ticketId());
    if (found.isEmpty()) {
      log.info(
          "Online scan {} rejected as INVALID: ticket {} not found", scanId, target.ticketId());
      return new OnlineScanOutcome(invalidOnlineResponse(scanId), false);
    }

    Ticket ticket = found.get();
    CheckinResult evaluated =
        dynamicQrVerifier.evaluate(
            ticket,
            target.parsedQr(),
            method,
            eventId,
            session.sessionId(),
            serverNow,
            session.checkinOpensAt(),
            session.checkinClosesAt());

    if (evaluated == CheckinResult.ACCEPTED) {
      int updated = ticketRepository.markCheckedInIfValid(ticket.getId(), scannedAt);
      if (updated == 1) {
        saveScan(
            scanId,
            ticket.getId(),
            staffAccountId,
            method,
            scannedAt,
            CheckinResult.ACCEPTED,
            null);
        writeCheckedInOutbox(scanId, ticket, staffAccountId, method, scannedAt, false, null);
        return new OnlineScanOutcome(
            onlineResponse(scanId, CheckinResult.ACCEPTED, ticket, null), true);
      }

      Ticket fresh = ticketRepository.findById(ticket.getId()).orElse(ticket);
      if (fresh.getStatus() == Ticket.Status.CHECKED_IN) {
        saveScan(
            scanId,
            fresh.getId(),
            staffAccountId,
            method,
            scannedAt,
            CheckinResult.ALREADY_CHECKED_IN,
            null);
        return new OnlineScanOutcome(
            onlineResponse(scanId, CheckinResult.ALREADY_CHECKED_IN, fresh, fresh.getCheckedInAt()),
            false);
      }

      saveScan(
          scanId, fresh.getId(), staffAccountId, method, scannedAt, CheckinResult.INVALID, null);
      return new OnlineScanOutcome(invalidOnlineResponse(scanId), false);
    }

    saveScan(scanId, ticket.getId(), staffAccountId, method, scannedAt, evaluated, null);
    if (evaluated == CheckinResult.INVALID) {
      return new OnlineScanOutcome(invalidOnlineResponse(scanId), false);
    }
    Instant firstCheckedInAt =
        evaluated == CheckinResult.ALREADY_CHECKED_IN ? ticket.getCheckedInAt() : null;
    return new OnlineScanOutcome(
        onlineResponse(scanId, evaluated, ticket, firstCheckedInAt), false);
  }

  /** Reads a previously committed online scan response after a concurrent duplicate-key race. */
  @Transactional(readOnly = true)
  public Optional<CheckinScanResponse> findExistingOnlineScan(UUID scanId) {
    return checkinScanRepository.findById(scanId).map(this::toExistingOnlineResponse);
  }

  /**
   * Reconciles one offline scan in an isolated {@code REQUIRES_NEW} transaction using row-level
   * locking and First-Scan Wins conflict resolution.
   */
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public OfflineScanOutcome processOfflineScan(
      UUID staffAccountId,
      String syncBatchId,
      UUID eventId,
      SessionSchedule session,
      UUID scanId,
      CheckinScan.Method method,
      String rawQrPayload,
      UUID manualTicketId,
      Instant scannedAt) {
    Optional<CheckinScan> existing = checkinScanRepository.findById(scanId);
    if (existing.isPresent()) {
      return new OfflineScanOutcome(toExistingOfflineResult(existing.get()), false);
    }

    ResolvedTarget target = resolveTarget(method, rawQrPayload, manualTicketId);
    if (!target.validInput()) {
      log.info(
          "Offline scan {} in batch {} rejected as INVALID: malformed payload",
          scanId,
          syncBatchId);
      return new OfflineScanOutcome(
          new SyncedScanResult(scanId.toString(), CheckinResult.INVALID, null), false);
    }

    Optional<Ticket> locked = ticketRepository.findByIdForUpdate(target.ticketId());
    if (locked.isEmpty()) {
      log.info(
          "Offline scan {} in batch {} rejected as INVALID: ticket {} not found",
          scanId,
          syncBatchId,
          target.ticketId());
      return new OfflineScanOutcome(
          new SyncedScanResult(scanId.toString(), CheckinResult.INVALID, null), false);
    }

    Ticket ticket = locked.get();
    if ("CANCELLED".equalsIgnoreCase(session.status())) {
      saveScan(
          scanId,
          ticket.getId(),
          staffAccountId,
          method,
          scannedAt,
          CheckinResult.INVALID,
          syncBatchId);
      return new OfflineScanOutcome(
          new SyncedScanResult(scanId.toString(), CheckinResult.INVALID, null), false);
    }

    CheckinResult evaluated =
        dynamicQrVerifier.evaluate(
            ticket,
            target.parsedQr(),
            method,
            eventId,
            session.sessionId(),
            scannedAt,
            session.checkinOpensAt(),
            session.checkinClosesAt());

    if (evaluated == CheckinResult.ACCEPTED) {
      ticket.setStatus(Ticket.Status.CHECKED_IN);
      ticket.setCheckedInAt(scannedAt);
      ticketRepository.save(ticket);
      saveScan(
          scanId,
          ticket.getId(),
          staffAccountId,
          method,
          scannedAt,
          CheckinResult.ACCEPTED,
          syncBatchId);
      writeCheckedInOutbox(scanId, ticket, staffAccountId, method, scannedAt, true, syncBatchId);
      return new OfflineScanOutcome(
          new SyncedScanResult(scanId.toString(), CheckinResult.ACCEPTED, scannedAt), true);
    }

    if (evaluated == CheckinResult.ALREADY_CHECKED_IN) {
      Instant currentFirst = ticket.getCheckedInAt();
      if (currentFirst == null || scannedAt.isBefore(currentFirst)) {
        // First-Scan Wins: promote this earlier offline scan without re-incrementing stats/outbox.
        ticket.setCheckedInAt(scannedAt);
        ticketRepository.save(ticket);
        checkinScanRepository.updateResultByTicketIdAndResult(
            ticket.getId(), CheckinResult.ACCEPTED.name(), CheckinResult.ALREADY_CHECKED_IN.name());
        saveScan(
            scanId,
            ticket.getId(),
            staffAccountId,
            method,
            scannedAt,
            CheckinResult.ACCEPTED,
            syncBatchId);
        return new OfflineScanOutcome(
            new SyncedScanResult(scanId.toString(), CheckinResult.ACCEPTED, scannedAt), false);
      }
      saveScan(
          scanId,
          ticket.getId(),
          staffAccountId,
          method,
          scannedAt,
          CheckinResult.ALREADY_CHECKED_IN,
          syncBatchId);
      return new OfflineScanOutcome(
          new SyncedScanResult(scanId.toString(), CheckinResult.ALREADY_CHECKED_IN, currentFirst),
          false);
    }

    saveScan(scanId, ticket.getId(), staffAccountId, method, scannedAt, evaluated, syncBatchId);
    return new OfflineScanOutcome(new SyncedScanResult(scanId.toString(), evaluated, null), false);
  }

  /** Reads a previously committed offline scan result after a concurrent duplicate-key race. */
  @Transactional(readOnly = true)
  public Optional<SyncedScanResult> findExistingOfflineScan(UUID scanId) {
    return checkinScanRepository.findById(scanId).map(this::toExistingOfflineResult);
  }

  private ResolvedTarget resolveTarget(
      CheckinScan.Method method, String rawQrPayload, UUID manualTicketId) {
    if (method == CheckinScan.Method.MANUAL) {
      if (manualTicketId == null) {
        return new ResolvedTarget(false, null, null);
      }
      return new ResolvedTarget(true, manualTicketId, null);
    }
    Optional<DynamicQrVerifier.ParsedQr> parsed = dynamicQrVerifier.parse(rawQrPayload);
    return parsed
        .map(qr -> new ResolvedTarget(true, qr.ticketId(), qr))
        .orElseGet(() -> new ResolvedTarget(false, null, null));
  }

  private void saveScan(
      UUID scanId,
      UUID ticketId,
      UUID staffAccountId,
      CheckinScan.Method method,
      Instant scannedAt,
      CheckinResult result,
      String syncBatchId) {
    CheckinScan scan =
        CheckinScan.builder()
            .id(scanId)
            .ticketId(ticketId)
            .staffAccountId(staffAccountId)
            .method(method)
            .scannedAt(scannedAt)
            .result(result.name())
            .syncBatchId(syncBatchId)
            .build();
    checkinScanRepository.save(scan);
  }

  private void writeCheckedInOutbox(
      UUID scanId,
      Ticket ticket,
      UUID staffAccountId,
      CheckinScan.Method method,
      Instant scannedAt,
      boolean syncedFromOffline,
      String syncBatchId) {
    TicketCheckedInPayload payload =
        new TicketCheckedInPayload(
            scanId.toString(),
            ticket.getId().toString(),
            ticket.getOrderId().toString(),
            ticket.getEventId().toString(),
            ticket.getSessionId().toString(),
            staffAccountId.toString(),
            method.name(),
            scannedAt,
            syncedFromOffline,
            syncBatchId);
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.TICKET_TOPIC)
            .aggregateType(AGGREGATE_TYPE_TICKET)
            .aggregateId(ticket.getOrderId().toString())
            .eventType(EVENT_TYPE_TICKET_CHECKED_IN)
            .payload(payload)
            .build();
    outboxWriter.write(message);
  }

  private CheckinScanResponse toExistingOnlineResponse(CheckinScan existing) {
    CheckinResult result = CheckinResult.valueOf(existing.getResult());
    if (result == CheckinResult.INVALID) {
      return invalidOnlineResponse(existing.getId());
    }
    Ticket ticket = ticketRepository.findById(existing.getTicketId()).orElse(null);
    if (ticket == null) {
      return new CheckinScanResponse(
          existing.getId().toString(),
          result,
          existing.getTicketId().toString(),
          null,
          null,
          null,
          result == CheckinResult.ALREADY_CHECKED_IN ? existing.getScannedAt() : null);
    }
    Instant firstCheckedInAt =
        result == CheckinResult.ALREADY_CHECKED_IN ? ticket.getCheckedInAt() : null;
    return onlineResponse(existing.getId(), result, ticket, firstCheckedInAt);
  }

  private SyncedScanResult toExistingOfflineResult(CheckinScan existing) {
    CheckinResult result = CheckinResult.valueOf(existing.getResult());
    Instant checkedInAt = null;
    if (result == CheckinResult.ACCEPTED || result == CheckinResult.ALREADY_CHECKED_IN) {
      checkedInAt =
          ticketRepository
              .findById(existing.getTicketId())
              .map(Ticket::getCheckedInAt)
              .orElse(existing.getScannedAt());
    }
    return new SyncedScanResult(existing.getId().toString(), result, checkedInAt);
  }

  private static CheckinScanResponse invalidOnlineResponse(UUID scanId) {
    return new CheckinScanResponse(
        scanId.toString(), CheckinResult.INVALID, null, null, null, null, null);
  }

  private static CheckinScanResponse onlineResponse(
      UUID scanId, CheckinResult result, Ticket ticket, Instant firstCheckedInAt) {
    return new CheckinScanResponse(
        scanId.toString(),
        result,
        ticket.getId().toString(),
        ticket.getTicketClassName(),
        ticket.getSeatLabel(),
        CheckinPrivacyUtil.maskName(ticket.getCustomerName()),
        firstCheckedInAt);
  }

  private record ResolvedTarget(
      boolean validInput, UUID ticketId, DynamicQrVerifier.ParsedQr parsedQr) {}
}
