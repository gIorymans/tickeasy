package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.refund.RefundRequestResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.RefundRequest;
import java.util.List;
import java.util.Map;

/** Builds refund request responses from the request and the current catalog data. */
public final class RefundRequestMapper {

  private RefundRequestMapper() {}

  /**
   * @param event the event of the request, null when it was deleted since
   * @param sessionsById sessions of the request that still exist
   */
  public static RefundRequestResponse toResponse(
      RefundRequest request, Event event, Map<String, EventSession> sessionsById) {
    return toResponse(request, event, sessionsById, null);
  }

  /** Same as above with the organization display name shown to admins. */
  public static RefundRequestResponse toResponse(
      RefundRequest request,
      Event event,
      Map<String, EventSession> sessionsById,
      String organizationName) {
    List<RefundRequestResponse.SessionItem> sessions =
        request.getSessionIds().stream()
            .map(sessionId -> toSessionItem(sessionId, sessionsById.get(sessionId)))
            .toList();
    RefundRequest.SettlementHoldSnapshot hold = request.getSettlementHold();
    RefundRequestResponse.Settlement settlement =
        hold == null
            ? null
            : new RefundRequestResponse.Settlement(
                hold.isSettlementExists(),
                hold.getSettlementId(),
                hold.getSettlementStatus(),
                hold.getHoldId(),
                hold.isApprovalRevoked());
    RefundRequest.Review review = request.getReview();
    return new RefundRequestResponse(
        request.getId(),
        request.getEventId(),
        request.getOrgId(),
        organizationName,
        event == null ? null : toName(event.getName()),
        request.getScope(),
        request.getStatus(),
        request.getReasonType(),
        request.getReason(),
        request.getAnnouncementText(),
        sessions,
        request.getPausedSessionIds() == null ? List.of() : request.getPausedSessionIds(),
        settlement,
        request.getSubmittedBy(),
        request.getSubmittedAt(),
        review == null
            ? null
            : new RefundRequestResponse.Review(
                review.getDecision(),
                review.getReviewedBy(),
                review.getReviewedAt(),
                review.getNote()),
        request.getFeeConfigVersion(),
        request.getUpdatedAt());
  }

  private static RefundRequestResponse.SessionItem toSessionItem(
      String sessionId, EventSession session) {
    if (session == null) {
      return new RefundRequestResponse.SessionItem(sessionId, null, null, null, null);
    }
    return new RefundRequestResponse.SessionItem(
        sessionId,
        session.getSessionNo(),
        session.getStartsAt(),
        session.getEndsAt(),
        session.getStatus());
  }

  private static RefundRequestResponse.LocalizedName toName(Category.LocalizedString name) {
    return name == null
        ? null
        : new RefundRequestResponse.LocalizedName(name.getVi(), name.getEn());
  }
}
