package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Detailed view of an event submission for administrator review. */
public record AdminEventSubmissionDetailResponse(
    String id,
    UUID orgId,
    String slug,
    LocalizedText name,
    EventResponse.Venue venue,
    LocalizedText description,
    String bannerUrl,
    LocalizedText rules,
    List<EventResponse.Faq> faqs,
    Instant saleStartAt,
    Instant saleEndAt,
    EventStatus status,
    ApprovalInfoResponse approval,
    SalesPolicyResponse salesPolicy,
    RefundPolicyResponse refundPolicy,
    List<EventResponse.CustomZone> customZones,
    List<TicketTypeResponse> ticketClasses,
    List<EventSessionResponse> sessions,
    Integer feeRateBp,
    FeeSource feeSource,
    Instant feeLockedAt,
    Long revision,
    LocalizedText category,
    List<SeatMapResponse> seatMaps) {

  /** Audit information about the submission and review process. */
  public record ApprovalInfoResponse(
      ApprovalStatus status,
      UUID submittedBy,
      Instant submittedAt,
      UUID assignedAdminId,
      Instant claimedAt,
      UUID reviewedBy,
      Instant reviewedAt,
      String reviewNote) {}
}
