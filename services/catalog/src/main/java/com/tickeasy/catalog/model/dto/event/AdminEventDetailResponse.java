package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.UserRole;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminEventDetailResponse(
    String id,
    UUID orgId,
    String slug,
    LocalizedText name,
    String bannerUrl,
    EventResponse.Venue venue,
    EventStatus status,
    boolean salePaused,
    UUID pausedBy,
    UserRole pausedByRole,
    Instant pausedAt,
    String pauseReason,
    Instant saleStartAt,
    Instant saleEndAt,
    Instant createdAt,
    Instant updatedAt,
    Integer feeRateBp,
    FeeSource feeSource,
    Instant feeLockedAt,
    Instant firstApprovedAt,
    Approval approval,
    ContentRemoval contentRemoval,
    List<ReviewHistoryEntry> reviewHistory) {

  public record Approval(
      ApprovalStatus status,
      UUID submittedBy,
      Instant submittedAt,
      UUID assignedAdminId,
      Instant claimedAt,
      UUID reviewedBy,
      Instant reviewedAt,
      String reviewNote) {}

  public record ContentRemoval(
      UUID removedBy, Instant removedAt, String reason, List<String> removedFields) {}

  public record ReviewHistoryEntry(
      String kind,
      String refId,
      String status,
      UUID submittedBy,
      Instant submittedAt,
      UUID reviewedBy,
      Instant reviewedAt,
      String reviewNote,
      List<String> changedFields) {}
}
