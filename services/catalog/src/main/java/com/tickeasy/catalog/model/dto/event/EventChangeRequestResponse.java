package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.EventChangeRequest;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/** Response representation of an event change request. */
public record EventChangeRequestResponse(
    String id,
    UUID eventId,
    UUID orgId,
    EventChangeRequest.Status status,
    Map<String, FieldDiffResponse> requestedChanges,
    String reason,
    UUID submittedBy,
    Instant submittedAt,
    UUID assignedAdminId,
    Instant claimedAt,
    UUID reviewedBy,
    Instant reviewedAt,
    String reviewNote,
    Long revision) {

  public record FieldDiffResponse(Object oldValue, Object newValue) {}

  public static EventChangeRequestResponse fromEntity(EventChangeRequest entity) {
    if (entity == null) {
      return null;
    }
    Map<String, FieldDiffResponse> changes = null;
    if (entity.getRequestedChanges() != null) {
      changes =
          entity.getRequestedChanges().entrySet().stream()
              .collect(
                  Collectors.toMap(
                      Map.Entry::getKey,
                      entry ->
                          new FieldDiffResponse(
                              entry.getValue().getOldValue(), entry.getValue().getNewValue())));
    }
    return new EventChangeRequestResponse(
        entity.getId() != null ? entity.getId().toHexString() : null,
        entity.getEventId(),
        entity.getOrgId(),
        entity.getStatus(),
        changes,
        entity.getReason(),
        entity.getSubmittedBy(),
        entity.getSubmittedAt(),
        entity.getAssignedAdminId(),
        entity.getClaimedAt(),
        entity.getReviewedBy(),
        entity.getReviewedAt(),
        entity.getReviewNote(),
        entity.getRevision());
  }
}
