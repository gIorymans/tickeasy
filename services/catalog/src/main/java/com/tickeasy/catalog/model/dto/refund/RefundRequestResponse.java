package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.OrganizerRefundReasonType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Refund request seen by the organizer and the admin. {@code eventName} and session details are
 * read from the current catalog; a session deleted since keeps only its id. {@code
 * organizationName} is filled for admins only and is null when Identity cannot be reached.
 */
public record RefundRequestResponse(
    UUID refundRequestId,
    UUID eventId,
    UUID orgId,
    String organizationName,
    LocalizedName eventName,
    RefundRequest.Scope scope,
    RefundRequest.Status status,
    OrganizerRefundReasonType reasonType,
    String reason,
    String announcementText,
    List<SessionItem> sessions,
    List<String> pausedSessionIds,
    Settlement settlement,
    UUID submittedBy,
    Instant submittedAt,
    Review review,
    String feeConfigVersion,
    Instant updatedAt) {

  public record LocalizedName(String vi, String en) {}

  public record SessionItem(
      String sessionId,
      Integer sessionNo,
      Instant startsAt,
      Instant endsAt,
      EventSessionStatus status) {}

  /** Analytics answer at submission; ids are null when no settlement existed. */
  public record Settlement(
      boolean settlementExists,
      String settlementId,
      String settlementStatus,
      String holdId,
      boolean approvalRevoked) {}

  public record Review(
      RefundRequest.Status decision, UUID reviewedBy, Instant reviewedAt, String note) {}
}
