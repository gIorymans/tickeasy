package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.AttendeeExportFilters;
import com.tickeasy.ticketing.model.dto.AttendeeExportResponse;
import com.tickeasy.ticketing.model.dto.CreateAttendeeExportRequest;
import com.tickeasy.ticketing.model.entity.AttendeeExport;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.service.AttendeeAccessGuard;
import com.tickeasy.ticketing.service.AttendeeExportService;
import java.time.Clock;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.task.TaskRejectedException;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class AttendeeExportServiceImpl implements AttendeeExportService {

  static final String QUEUE_FULL_MESSAGE = "Export worker queue is full, please retry";

  private final AttendeeAccessGuard accessGuard;
  private final AttendeeExportPersistenceService persistenceService;
  private final AttendeeExportWorker exportWorker;
  private final ObjectProvider<ObjectStorageService> objectStorageProvider;
  private final Clock clock;

  @Override
  public AttendeeExportResponse createExport(
      UUID organizationId, UUID accountId, UUID eventId, CreateAttendeeExportRequest request) {
    accessGuard.requireExportAccess(organizationId, accountId, eventId);

    CreateAttendeeExportRequest effective =
        request != null ? request : new CreateAttendeeExportRequest(null, null, null, null);
    UUID sessionId = parseOptionalUuid(effective.sessionId());
    String ticketClass = normalizeOptionalText(effective.ticketClass());
    Ticket.Status status = parseOptionalStatus(effective.status());
    String query = normalizeOptionalText(effective.q());

    if (objectStorageProvider.getIfAvailable() == null) {
      throw new TicketException(ErrorCode.TICKET_EXPORT_STORAGE_UNAVAILABLE);
    }

    UUID exportId = UUID.randomUUID();
    AttendeeExport export =
        AttendeeExport.builder()
            .id(exportId)
            .eventId(eventId)
            .orgId(organizationId)
            .requestedBy(accountId)
            .sessionId(sessionId)
            .status(AttendeeExport.Status.PENDING)
            .filtersJson(new AttendeeExportFilters(sessionId, ticketClass, status, query))
            .fileName("attendees-" + eventId + "-" + exportId + ".csv")
            .createdAt(clock.instant())
            .build();

    AttendeeExport saved = persistenceService.createPendingExport(export);
    try {
      exportWorker.processExport(saved.getId());
    } catch (TaskRejectedException ex) {
      log.warn("Attendee export worker rejected job {} because queue is full", saved.getId(), ex);
      persistenceService.markFailed(saved.getId(), QUEUE_FULL_MESSAGE, clock.instant());
      throw new TicketException(ErrorCode.RATE_LIMIT_EXCEEDED);
    }
    return toResponse(saved, null);
  }

  @Override
  public AttendeeExportResponse getExport(
      UUID organizationId, UUID accountId, UUID eventId, UUID exportId) {
    accessGuard.requireExportAccess(organizationId, accountId, eventId);

    AttendeeExport export =
        persistenceService
            .findByIdAndEventIdAndOrgId(exportId, eventId, organizationId)
            .orElseThrow(() -> new TicketException(ErrorCode.TICKET_EXPORT_NOT_FOUND));

    String downloadUrl = null;
    boolean expired =
        export.getExpiresAt() != null && clock.instant().isAfter(export.getExpiresAt());
    if (export.getStatus() == AttendeeExport.Status.COMPLETED && !expired) {
      ObjectStorageService storage = objectStorageProvider.getIfAvailable();
      if (storage == null || export.getFileKey() == null || export.getFileKey().isBlank()) {
        throw new TicketException(ErrorCode.TICKET_EXPORT_STORAGE_UNAVAILABLE);
      }
      try {
        downloadUrl = storage.createPresignedDownloadUrl(export.getFileKey(), null);
      } catch (RuntimeException ex) {
        log.error("Failed to create presigned URL for export {}", exportId, ex);
        throw new TicketException(ErrorCode.TICKET_EXPORT_STORAGE_UNAVAILABLE);
      }
    }

    return toResponse(export, downloadUrl);
  }

  private static UUID parseOptionalUuid(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    String trimmed = raw.trim();
    if (!trimmed.matches(Patterns.UUID)) {
      throw new TicketException(ErrorCode.VALIDATION_ERROR);
    }
    return UUID.fromString(trimmed);
  }

  private static Ticket.Status parseOptionalStatus(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return Ticket.Status.valueOf(raw.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException ex) {
      throw new TicketException(ErrorCode.VALIDATION_ERROR);
    }
  }

  private static String normalizeOptionalText(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return raw.trim();
  }

  private static AttendeeExportResponse toResponse(AttendeeExport export, String downloadUrl) {
    return new AttendeeExportResponse(
        export.getId().toString(),
        export.getEventId().toString(),
        export.getStatus(),
        export.getFileName(),
        export.getRowCount(),
        downloadUrl,
        export.getErrorMessage(),
        export.getCreatedAt(),
        export.getCompletedAt(),
        export.getExpiresAt());
  }
}
