package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.ticketing.model.dto.AttendeeExportFilters;
import com.tickeasy.ticketing.model.entity.AttendeeExport;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.AttendeeCsvFormatter;
import java.io.BufferedWriter;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class AttendeeExportWorker {

  static final int EXPORT_BATCH_SIZE = 500;
  static final String CSV_CONTENT_TYPE = "text/csv; charset=utf-8";
  static final Duration EXPORT_RETENTION = Duration.ofDays(7);
  static final String STORAGE_UNAVAILABLE_MESSAGE = "Export file storage is unavailable";
  static final String EXPORT_FAILED_MESSAGE = "Attendee export failed";

  private final AttendeeExportPersistenceService persistenceService;
  private final TicketRepository ticketRepository;
  private final ObjectProvider<ObjectStorageService> objectStorageProvider;
  private final Clock clock;

  @Async("attendeeExportExecutor")
  public void processExport(UUID exportId) {
    AttendeeExport export = persistenceService.markProcessing(exportId).orElse(null);
    if (export == null) {
      log.warn("Attendee export job {} was not found when starting async worker", exportId);
      return;
    }

    ObjectStorageService storage = objectStorageProvider.getIfAvailable();
    if (storage == null) {
      log.error("MinIO ObjectStorageService is unavailable while processing export {}", exportId);
      persistenceService.markFailed(exportId, STORAGE_UNAVAILABLE_MESSAGE, clock.instant());
      return;
    }

    Path tempFile = null;
    try {
      tempFile = Files.createTempFile("attendee-export-" + exportId + "-", ".csv");
      int rowCount = writeCsvFile(tempFile, export);
      long size = Files.size(tempFile);
      String objectKey = buildObjectKey(export.getOrgId(), export.getEventId(), exportId);
      try (InputStream inputStream = Files.newInputStream(tempFile)) {
        storage.upload(objectKey, inputStream, size, CSV_CONTENT_TYPE);
      }
      Instant completedAt = clock.instant();
      persistenceService.markCompleted(
          exportId,
          objectKey,
          export.getFileName(),
          rowCount,
          completedAt,
          completedAt.plus(EXPORT_RETENTION));
    } catch (Exception ex) {
      log.error("Attendee export job {} failed", exportId, ex);
      String clientMessage =
          ex instanceof ObjectStorageException
              ? STORAGE_UNAVAILABLE_MESSAGE
              : EXPORT_FAILED_MESSAGE;
      persistenceService.markFailed(exportId, clientMessage, clock.instant());
    } finally {
      deleteTempFileQuietly(tempFile);
    }
  }

  private int writeCsvFile(Path tempFile, AttendeeExport export) throws IOException {
    AttendeeExportFilters filters = export.getFiltersJson();
    UUID sessionId = filters != null ? filters.sessionId() : export.getSessionId();
    String ticketClass = filters != null ? filters.ticketClass() : null;
    Ticket.Status status = filters != null ? filters.status() : null;
    String query = filters != null ? filters.query() : null;

    int rowCount = 0;
    Instant afterIssuedAt = null;
    UUID afterId = null;
    try (BufferedWriter writer = Files.newBufferedWriter(tempFile, StandardCharsets.UTF_8)) {
      writer.write(AttendeeCsvFormatter.UTF8_BOM);
      writer.write(AttendeeCsvFormatter.HEADER);
      writer.write(AttendeeCsvFormatter.LINE_SEPARATOR);

      while (true) {
        List<Ticket> batch =
            ticketRepository.findAttendeesBatch(
                export.getEventId(),
                sessionId,
                ticketClass,
                status,
                query,
                afterIssuedAt,
                afterId,
                EXPORT_BATCH_SIZE);
        if (batch.isEmpty()) {
          break;
        }
        for (Ticket ticket : batch) {
          writer.write(AttendeeCsvFormatter.formatRow(ticket));
          writer.write(AttendeeCsvFormatter.LINE_SEPARATOR);
          rowCount++;
        }
        if (batch.size() < EXPORT_BATCH_SIZE) {
          break;
        }
        Ticket last = batch.get(batch.size() - 1);
        afterIssuedAt = last.getIssuedAt();
        afterId = last.getId();
      }
    }
    return rowCount;
  }

  private static String buildObjectKey(UUID orgId, UUID eventId, UUID exportId) {
    return "attendee-exports/" + orgId + "/" + eventId + "/" + exportId + ".csv";
  }

  private static void deleteTempFileQuietly(Path tempFile) {
    if (tempFile == null) {
      return;
    }
    try {
      Files.deleteIfExists(tempFile);
    } catch (IOException ex) {
      log.warn("Failed to delete temporary attendee export file {}", tempFile, ex);
    }
  }
}
