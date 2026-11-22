package com.tickeasy.catalog.model.entity;

import com.tickeasy.common.enums.OrganizerRefundReasonType;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * Organizer request to refund 100% of what buyers paid for some sessions of an event. Catalog owns
 * the request; Booking runs the refund saga after an admin approves it.
 */
@Document(collection = "refund_requests")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefundRequest {

  /** Unfinished statuses keep their sessions claimed and block settlement payouts. */
  public static final Set<Status> UNFINISHED_STATUSES =
      Set.of(Status.PENDING_APPROVAL, Status.APPROVED, Status.PROCESSING, Status.ACTION_REQUIRED);

  /** Generated before the Analytics hold so that the hold references this request. */
  @Id private UUID id;

  @Field("eventId")
  private UUID eventId;

  @Field("orgId")
  private UUID orgId;

  @Field("scope")
  private Scope scope;

  /** Sessions covered by the request, sorted; an EVENT scope is expanded when submitted. */
  @Field("sessionIds")
  private List<String> sessionIds;

  /** Covered sessions whose sales were paused by this request. */
  @Field("pausedSessionIds")
  private List<String> pausedSessionIds;

  @Field("reasonType")
  private OrganizerRefundReasonType reasonType;

  @Field("reason")
  private String reason;

  @Field("announcementText")
  private String announcementText;

  @Field("status")
  private Status status;

  /** Settlement state reported by Analytics when the request was submitted. */
  @Field("settlementHold")
  private SettlementHoldSnapshot settlementHold;

  @Field("submittedBy")
  private UUID submittedBy;

  @Field("submittedAt")
  private Instant submittedAt;

  @Field("review")
  private Review review;

  /** Platform finance configuration version in force when the request was approved. */
  @Field("feeConfigVersion")
  private String feeConfigVersion;

  @Field("createdAt")
  private Instant createdAt;

  @Field("updatedAt")
  private Instant updatedAt;

  /** What the organizer selected. */
  public enum Scope {
    EVENT,
    SESSIONS
  }

  /** Request lifecycle (organizer-refund-request-flow.md 5). */
  public enum Status {
    PENDING_APPROVAL,
    APPROVED,
    REJECTED,
    PROCESSING,
    ACTION_REQUIRED,
    COMPLETED
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class SettlementHoldSnapshot {

    /** False when the event had no settlement yet; the request status then blocks payouts. */
    @Field("settlementExists")
    private boolean settlementExists;

    @Field("settlementId")
    private String settlementId;

    @Field("settlementStatus")
    private String settlementStatus;

    @Field("holdId")
    private String holdId;

    @Field("approvalRevoked")
    private boolean approvalRevoked;
  }

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class Review {

    @Field("decision")
    private Status decision;

    @Field("reviewedBy")
    private UUID reviewedBy;

    @Field("reviewedAt")
    private Instant reviewedAt;

    /** Approval note or rejection reason. */
    @Field("note")
    private String note;
  }
}
