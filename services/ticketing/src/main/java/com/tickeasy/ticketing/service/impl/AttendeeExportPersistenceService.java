package com.tickeasy.ticketing.service.impl;

import com.tickeasy.ticketing.model.entity.AttendeeExport;
import com.tickeasy.ticketing.repository.AttendeeExportRepository;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class AttendeeExportPersistenceService {

  private static final int MAX_ERROR_MESSAGE_LENGTH = 500;

  private final AttendeeExportRepository attendeeExportRepository;

  @Transactional
  public AttendeeExport createPendingExport(AttendeeExport export) {
    return attendeeExportRepository.save(export);
  }

  @Transactional
  public Optional<AttendeeExport> markProcessing(UUID exportId) {
    return attendeeExportRepository
        .findById(exportId)
        .map(
            export -> {
              export.setStatus(AttendeeExport.Status.PROCESSING);
              return attendeeExportRepository.save(export);
            });
  }

  @Transactional
  public void markCompleted(
      UUID exportId,
      String fileKey,
      String fileName,
      int rowCount,
      Instant completedAt,
      Instant expiresAt) {
    attendeeExportRepository
        .findById(exportId)
        .ifPresent(
            export -> {
              export.setStatus(AttendeeExport.Status.COMPLETED);
              export.setFileKey(fileKey);
              export.setFileName(fileName);
              export.setRowCount(rowCount);
              export.setErrorMessage(null);
              export.setCompletedAt(completedAt);
              export.setExpiresAt(expiresAt);
              attendeeExportRepository.save(export);
            });
  }

  @Transactional
  public void markFailed(UUID exportId, String errorMessage, Instant completedAt) {
    attendeeExportRepository
        .findById(exportId)
        .ifPresent(
            export -> {
              export.setStatus(AttendeeExport.Status.FAILED);
              export.setErrorMessage(truncate(errorMessage));
              export.setCompletedAt(completedAt);
              attendeeExportRepository.save(export);
            });
  }

  @Transactional(readOnly = true)
  public Optional<AttendeeExport> findByIdAndEventIdAndOrgId(
      UUID exportId, UUID eventId, UUID orgId) {
    return attendeeExportRepository.findByIdAndEventIdAndOrgId(exportId, eventId, orgId);
  }

  private static String truncate(String message) {
    if (message == null || message.isBlank()) {
      return "Attendee export failed";
    }
    return message.length() <= MAX_ERROR_MESSAGE_LENGTH
        ? message
        : message.substring(0, MAX_ERROR_MESSAGE_LENGTH);
  }
}
