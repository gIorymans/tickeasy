package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinAccessPort;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinEventResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchItemRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.model.dto.CheckinSessionInfo;
import com.tickeasy.ticketing.model.dto.CheckinSessionResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketPageResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketSearchResponse;
import com.tickeasy.ticketing.model.dto.SessionCheckinStatsResponse;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.SyncedScanResult;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.CheckinCounterPort;
import com.tickeasy.ticketing.service.CheckinPrivacyUtil;
import com.tickeasy.ticketing.service.CheckinService;
import com.tickeasy.ticketing.service.DynamicQrVerifier;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

/**
 * Orchestrates check-in APIs without holding a database transaction across Identity gRPC, Catalog
 * gRPC, or Redis calls.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CheckinServiceImpl implements CheckinService {

  private static final int MAX_DATASET_PAGE_SIZE = 500;
  private static final int MAX_SEARCH_RESULTS = 50;
  private static final int MAX_BATCH_SIZE = 200;
  private static final Pattern SHA256_HEX_PATTERN = Pattern.compile("^[0-9a-fA-F]{64}$");

  private final CheckinAccessPort checkinAccessPort;
  private final CheckinEventCatalogPort checkinEventCatalogPort;
  private final CheckinCounterPort checkinCounterPort;
  private final TicketRepository ticketRepository;
  private final CheckinPersistenceService checkinPersistenceService;
  private final DynamicQrVerifier dynamicQrVerifier;
  private final Clock clock;

  @Override
  public List<CheckinEventResponse> listCheckinEvents(UUID accountId) {
    List<AccountCheckinAccess> accesses = checkinAccessPort.listAccountCheckinAccess(accountId);
    if (accesses.isEmpty()) {
      return List.of();
    }

    Set<UUID> orgWideIds = new LinkedHashSet<>();
    Set<UUID> assignedEventIds = new LinkedHashSet<>();
    Map<UUID, String> roleByOrgId = new LinkedHashMap<>();
    Map<UUID, String> roleByEventId = new LinkedHashMap<>();

    for (AccountCheckinAccess access : accesses) {
      if (access.orgWide()) {
        orgWideIds.add(access.organizationId());
        roleByOrgId.putIfAbsent(access.organizationId(), access.role());
      } else if (access.assignedEventIds() != null) {
        for (UUID eventId : access.assignedEventIds()) {
          assignedEventIds.add(eventId);
          roleByEventId.putIfAbsent(eventId, access.role());
        }
      }
    }

    if (orgWideIds.isEmpty() && assignedEventIds.isEmpty()) {
      return List.of();
    }

    List<CheckinEventSummaryInfo> events =
        checkinEventCatalogPort.listCheckinEvents(orgWideIds, assignedEventIds);
    List<CheckinEventResponse> responses = new ArrayList<>(events.size());
    for (CheckinEventSummaryInfo event : events) {
      String role =
          event.organizationId() != null && roleByOrgId.containsKey(event.organizationId())
              ? roleByOrgId.get(event.organizationId())
              : roleByEventId.get(event.eventId());
      responses.add(
          new CheckinEventResponse(
              event.eventId().toString(),
              event.organizationId() != null ? event.organizationId().toString() : null,
              event.slug(),
              event.status(),
              event.name(),
              event.venueName(),
              event.venueAddress(),
              event.cityName(),
              event.bannerUrl(),
              role,
              true));
    }
    return List.copyOf(responses);
  }

  @Override
  public CheckinEventSessionsResponse listCheckinEventSessions(UserContext actor, UUID eventId) {
    Optional<CheckinEventSessionsInfo> found = checkinEventCatalogPort.findSessionsByEvent(eventId);
    if (found.isEmpty()) {
      CheckinPermission permission =
          checkinAccessPort.checkEventCheckinPermission(
              actor.getUserId(), eventId, actor.getOrganizationId());
      if (!permission.allowed()) {
        throw new TicketException(ErrorCode.CHECKIN_ACCESS_DENIED);
      }
      throw new TicketException(ErrorCode.RESOURCE_NOT_FOUND);
    }

    CheckinEventSessionsInfo info = found.get();
    UUID organizationId =
        info.organizationId() != null ? info.organizationId() : actor.getOrganizationId();
    CheckinPermission permission =
        checkinAccessPort.checkEventCheckinPermission(actor.getUserId(), eventId, organizationId);
    if (!permission.allowed()) {
      throw new TicketException(ErrorCode.CHECKIN_ACCESS_DENIED);
    }

    List<CheckinSessionResponse> sessions =
        info.sessions().stream().map(CheckinServiceImpl::toSessionResponse).toList();
    return new CheckinEventSessionsResponse(eventId.toString(), sessions, clock.instant());
  }

  @Override
  public CheckinTicketPageResponse listSessionTickets(
      UserContext actor, UUID eventId, UUID sessionId, int page, int pageSize) {
    if (page < 0) {
      throw new TicketException(ErrorCode.INVALID_PAGE_INDEX);
    }
    if (pageSize < 1 || pageSize > MAX_DATASET_PAGE_SIZE) {
      throw new TicketException(ErrorCode.INVALID_PAGE_SIZE);
    }

    SessionSchedule session = resolveAuthorizedSession(actor, eventId, sessionId).session();
    Page<Ticket> ticketPage =
        ticketRepository.findByEventIdAndSessionId(
            eventId, sessionId, PageRequest.of(page, pageSize, Sort.by("id").ascending()));

    List<CheckinTicketResponse> content =
        ticketPage.getContent().stream().map(CheckinServiceImpl::toCheckinTicketResponse).toList();

    return new CheckinTicketPageResponse(
        content,
        ticketPage.getNumber(),
        ticketPage.getSize(),
        ticketPage.getTotalElements(),
        ticketPage.getTotalPages(),
        ticketPage.hasNext(),
        session.checkinOpensAt(),
        session.checkinClosesAt(),
        clock.instant());
  }

  @Override
  public CheckinTicketSearchResponse searchSessionTickets(
      UserContext actor, UUID eventId, UUID sessionId, String query) {
    resolveAuthorizedSession(actor, eventId, sessionId);
    String trimmed = query == null ? "" : query.trim();
    if (trimmed.isEmpty()) {
      return new CheckinTicketSearchResponse(List.of(), 0, clock.instant());
    }

    List<Ticket> matched;
    PageRequest limit = PageRequest.of(0, MAX_SEARCH_RESULTS);
    if (trimmed.matches(Patterns.UUID)) {
      matched =
          ticketRepository.findByEventIdAndSessionIdAndOrderIdOrderByIdAsc(
              eventId, sessionId, UUID.fromString(trimmed));
      if (matched.size() > MAX_SEARCH_RESULTS) {
        matched = matched.subList(0, MAX_SEARCH_RESULTS);
      }
    } else if (SHA256_HEX_PATTERN.matcher(trimmed).matches()) {
      String targetHash = trimmed.toLowerCase(Locale.ROOT);
      matched =
          ticketRepository.findByEventIdAndSessionId(eventId, sessionId).stream()
              .filter(
                  ticket ->
                      CheckinPrivacyUtil.hashPhone(ticket.getCustomerPhone()).equals(targetHash))
              .sorted(Comparator.comparing(Ticket::getId))
              .limit(MAX_SEARCH_RESULTS)
              .toList();
    } else {
      String textPattern =
          "%" + CheckinPrivacyUtil.escapeLike(trimmed.toLowerCase(Locale.ROOT)) + "%";
      String digits = trimmed.replaceAll("\\D", "");
      if (digits.isEmpty()) {
        matched = ticketRepository.searchByNameOrPhone(eventId, sessionId, textPattern, limit);
      } else {
        matched =
            ticketRepository.searchByNameOrPhoneDigits(
                eventId,
                sessionId,
                textPattern,
                "%" + CheckinPrivacyUtil.escapeLike(digits) + "%",
                limit);
      }
    }

    List<CheckinTicketResponse> content =
        matched.stream().map(CheckinServiceImpl::toCheckinTicketResponse).toList();
    return new CheckinTicketSearchResponse(content, content.size(), clock.instant());
  }

  @Override
  public CheckinScanResponse scanOnline(UserContext actor, CheckinScanRequest request) {
    UUID scanId = parseUuid(request.scanId(), ErrorCode.CHECKIN_SCAN_ID_INVALID);
    UUID eventId = parseUuid(request.eventId(), ErrorCode.VALIDATION_ERROR);
    UUID sessionId = parseUuid(request.sessionId(), ErrorCode.VALIDATION_ERROR);
    CheckinScan.Method method =
        request.method() == null ? CheckinScan.Method.QR_SCAN : request.method();
    UUID manualTicketId = resolveManualTicketId(method, request.ticketId());

    SessionSchedule session = resolveAuthorizedSession(actor, eventId, sessionId).session();
    Instant serverNow = clock.instant();
    if ("CANCELLED".equalsIgnoreCase(session.status())
        || !dynamicQrVerifier.isWithinWindow(
            serverNow, session.checkinOpensAt(), session.checkinClosesAt())) {
      throw new TicketException(ErrorCode.CHECKIN_SESSION_UNAVAILABLE);
    }

    CheckinPersistenceService.OnlineScanOutcome outcome;
    try {
      outcome =
          checkinPersistenceService.recordOnlineScan(
              actor.getUserId(),
              scanId,
              eventId,
              session,
              method,
              request.qrPayload(),
              manualTicketId,
              request.scannedAt(),
              serverNow);
    } catch (DataIntegrityViolationException ex) {
      return checkinPersistenceService.findExistingOnlineScan(scanId).orElseThrow(() -> ex);
    }

    if (outcome.newlyCheckedIn()) {
      checkinCounterPort.increment(sessionId);
    }
    return outcome.response();
  }

  @Override
  public CheckinScanBatchResponse syncOfflineBatch(
      UserContext actor, CheckinScanBatchRequest request) {
    List<CheckinScanBatchItemRequest> scans = request.scans();
    if (scans == null || scans.isEmpty() || scans.size() > MAX_BATCH_SIZE) {
      throw new TicketException(ErrorCode.CHECKIN_BATCH_TOO_LARGE);
    }

    UUID eventId = parseUuid(request.eventId(), ErrorCode.VALIDATION_ERROR);
    UUID sessionId = parseUuid(request.sessionId(), ErrorCode.VALIDATION_ERROR);
    List<ValidatedBatchItem> validatedItems = validateBatchItems(scans);

    SessionAccessResult accessResult = fetchSessionAndAccess(actor, eventId, sessionId);
    SessionSchedule session = accessResult.session();
    if (!session.eventId().equals(eventId)) {
      throw new TicketException(ErrorCode.CHECKIN_SESSION_UNAVAILABLE);
    }
    boolean accessRevoked = !accessResult.allowed();

    validatedItems.sort(
        Comparator.comparing(ValidatedBatchItem::scannedAt)
            .thenComparing(ValidatedBatchItem::scanId));

    List<SyncedScanResult> results = new ArrayList<>(validatedItems.size());
    for (ValidatedBatchItem item : validatedItems) {
      CheckinPersistenceService.OfflineScanOutcome outcome;
      try {
        outcome =
            checkinPersistenceService.processOfflineScan(
                actor.getUserId(),
                request.syncBatchId(),
                eventId,
                session,
                item.scanId(),
                item.method(),
                item.qrPayload(),
                item.manualTicketId(),
                item.scannedAt());
      } catch (DataIntegrityViolationException ex) {
        SyncedScanResult replay =
            checkinPersistenceService.findExistingOfflineScan(item.scanId()).orElseThrow(() -> ex);
        results.add(replay);
        continue;
      }

      if (outcome.newlyCheckedIn()) {
        checkinCounterPort.increment(sessionId);
      }
      results.add(outcome.result());
    }

    return new CheckinScanBatchResponse(request.syncBatchId(), accessRevoked, List.copyOf(results));
  }

  @Override
  public SessionCheckinStatsResponse getSessionCheckinStats(UserContext actor, UUID sessionId) {
    SessionSchedule session = checkinEventCatalogPort.getSession(sessionId);
    UUID organizationId =
        session.organizationId() != null ? session.organizationId() : actor.getOrganizationId();
    CheckinPermission permission =
        checkinAccessPort.checkEventCheckinPermission(
            actor.getUserId(), session.eventId(), organizationId);
    if (!permission.allowed()) {
      throw new TicketException(ErrorCode.CHECKIN_ACCESS_DENIED);
    }

    long totalTickets =
        ticketRepository.countBySessionIdAndStatusNot(sessionId, Ticket.Status.VOIDED);
    long checkedInTickets =
        checkinCounterPort
            .getCount(sessionId)
            .orElseGet(
                () ->
                    ticketRepository.countBySessionIdAndStatus(
                        sessionId, Ticket.Status.CHECKED_IN));
    long remainingTickets = Math.max(0L, totalTickets - checkedInTickets);
    int checkinRateBp =
        totalTickets == 0
            ? 0
            : (int) Math.min(10_000L, Math.round((checkedInTickets * 10_000.0) / totalTickets));

    return new SessionCheckinStatsResponse(
        sessionId.toString(),
        session.eventId().toString(),
        totalTickets,
        checkedInTickets,
        remainingTickets,
        checkinRateBp,
        clock.instant());
  }

  private SessionAccessResult resolveAuthorizedSession(
      UserContext actor, UUID eventId, UUID sessionId) {
    SessionAccessResult result = fetchSessionAndAccess(actor, eventId, sessionId);
    if (!result.allowed()) {
      throw new TicketException(ErrorCode.CHECKIN_ACCESS_DENIED);
    }
    if (!result.session().eventId().equals(eventId)) {
      throw new TicketException(ErrorCode.CHECKIN_SESSION_UNAVAILABLE);
    }
    return result;
  }

  /**
   * Queries Identity and Catalog in parallel (with MDC propagation) and resolves organization-wide
   * {@code ORG_MANAGER} access using Catalog's {@code organizationId} if the header omitted it.
   */
  private SessionAccessResult fetchSessionAndAccess(
      UserContext actor, UUID eventId, UUID sessionId) {
    Map<String, String> mdcContext = MDC.getCopyOfContextMap();
    UUID initialOrgId = actor.getOrganizationId();

    CompletableFuture<CheckinPermission> permissionFuture =
        supplyWithMdc(
            mdcContext,
            () ->
                checkinAccessPort.checkEventCheckinPermission(
                    actor.getUserId(), eventId, initialOrgId));
    CompletableFuture<SessionSchedule> sessionFuture =
        supplyWithMdc(mdcContext, () -> checkinEventCatalogPort.getSession(sessionId));

    CheckinPermission permission = unwrapFuture(permissionFuture);
    SessionSchedule session = unwrapFuture(sessionFuture);

    boolean allowed;
    if (session.organizationId() != null
        && !Objects.equals(initialOrgId, session.organizationId())) {
      allowed =
          checkinAccessPort
              .checkEventCheckinPermission(actor.getUserId(), eventId, session.organizationId())
              .allowed();
    } else {
      allowed = permission.allowed();
    }
    return new SessionAccessResult(session, allowed);
  }

  private static <T> CompletableFuture<T> supplyWithMdc(
      Map<String, String> mdcContext, Supplier<T> supplier) {
    return CompletableFuture.supplyAsync(
        () -> {
          Map<String, String> previous = MDC.getCopyOfContextMap();
          if (mdcContext != null) {
            MDC.setContextMap(mdcContext);
          } else {
            MDC.clear();
          }
          try {
            return supplier.get();
          } finally {
            if (previous != null) {
              MDC.setContextMap(previous);
            } else {
              MDC.clear();
            }
          }
        });
  }

  private static <T> T unwrapFuture(CompletableFuture<T> future) {
    try {
      return future.join();
    } catch (CompletionException ex) {
      Throwable cause = ex.getCause();
      if (cause instanceof RuntimeException runtimeEx) {
        throw runtimeEx;
      }
      throw ex;
    }
  }

  private static List<ValidatedBatchItem> validateBatchItems(
      List<CheckinScanBatchItemRequest> scans) {
    List<ValidatedBatchItem> validated = new ArrayList<>(scans.size());
    for (CheckinScanBatchItemRequest item : scans) {
      if (item == null) {
        throw new TicketException(ErrorCode.VALIDATION_ERROR);
      }
      UUID scanId = parseUuid(item.scanId(), ErrorCode.CHECKIN_SCAN_ID_INVALID);
      if (item.scannedAt() == null) {
        throw new TicketException(ErrorCode.VALIDATION_ERROR);
      }
      CheckinScan.Method method =
          item.method() == null ? CheckinScan.Method.QR_SCAN : item.method();
      UUID manualTicketId = resolveManualTicketId(method, item.ticketId());
      validated.add(
          new ValidatedBatchItem(
              scanId, method, item.qrPayload(), manualTicketId, item.scannedAt()));
    }
    return validated;
  }

  private static UUID resolveManualTicketId(CheckinScan.Method method, String rawTicketId) {
    if (method != CheckinScan.Method.MANUAL) {
      return null;
    }
    if (rawTicketId == null || rawTicketId.isBlank()) {
      throw new TicketException(ErrorCode.CHECKIN_TICKET_ID_REQUIRED);
    }
    return parseUuid(rawTicketId, ErrorCode.TICKET_ID_INVALID);
  }

  private static UUID parseUuid(String raw, ErrorCode errorCode) {
    if (raw == null || !raw.matches(Patterns.UUID)) {
      throw new TicketException(errorCode);
    }
    return UUID.fromString(raw);
  }

  private static CheckinSessionResponse toSessionResponse(CheckinSessionInfo info) {
    return new CheckinSessionResponse(
        info.sessionId().toString(),
        info.sessionNo(),
        info.startsAt(),
        info.endsAt(),
        info.checkinOpensAt(),
        info.checkinClosesAt(),
        info.status());
  }

  private static CheckinTicketResponse toCheckinTicketResponse(Ticket ticket) {
    return new CheckinTicketResponse(
        ticket.getId().toString(),
        ticket.getEventId().toString(),
        ticket.getSessionId().toString(),
        ticket.getTicketClassName(),
        ticket.getSeatLabel(),
        ticket.getStatus(),
        ticket.getQrSecretHash(),
        ticket.getCheckedInAt(),
        CheckinPrivacyUtil.maskName(ticket.getCustomerName()),
        CheckinPrivacyUtil.maskPhone(ticket.getCustomerPhone()),
        CheckinPrivacyUtil.hashPhone(ticket.getCustomerPhone()));
  }

  private record SessionAccessResult(SessionSchedule session, boolean allowed) {}

  private record ValidatedBatchItem(
      UUID scanId,
      CheckinScan.Method method,
      String qrPayload,
      UUID manualTicketId,
      Instant scannedAt) {}
}
