package com.tickeasy.analytics.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "settlements", uniqueConstraints = @UniqueConstraint(columnNames = "event_id"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Settlement {
  public enum Status {
    CALCULATED,
    ON_HOLD,
    APPROVED,
    PARTIALLY_PAID,
    PAID,
    CANCELLED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "settlement_number", nullable = false, updatable = false, length = 32)
  private String settlementNumber;

  @Column(name = "event_name_vi", length = 500)
  private String eventNameVi;

  @Column(name = "event_name_en", length = 500)
  private String eventNameEn;

  @Column(name = "organizer_name", length = 255)
  private String organizerName;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(length = 10)
  private String currency;

  @Column(name = "gross_amount", nullable = false)
  private long grossAmount;

  @Column(name = "discount_amount", nullable = false)
  private long discountAmount;

  @Column(name = "organizer_discount_amount", nullable = false)
  private long organizerDiscountAmount;

  @Column(name = "platform_discount_amount", nullable = false)
  private long platformDiscountAmount;

  @Column(name = "platform_subsidy_amount", nullable = false)
  private long platformSubsidyAmount;

  @Column(name = "platform_fee_amount", nullable = false)
  private long platformFeeAmount;

  @Column(name = "gateway_fee_amount", nullable = false)
  private long gatewayFeeAmount;

  @Column(name = "refunded_amount", nullable = false)
  private long refundedAmount;

  @Column(name = "organizer_receivable_amount", nullable = false)
  private long organizerReceivableAmount;

  @Column(name = "organizer_liability_amount", nullable = false)
  private long organizerLiabilityAmount;

  @Column(name = "org_net_amount", nullable = false)
  private long orgNetAmount;

  @Column(name = "debt_amount", nullable = false)
  private long debtAmount;

  @Column(name = "calculated_at")
  private Instant calculatedAt;

  @Column(name = "finalized_at")
  private Instant finalizedAt;

  @Column(name = "approved_by")
  private UUID approvedBy;

  @Column(name = "payout_due_at")
  private Instant payoutDueAt;

  /** Milestone D: end of the last session that was not cancelled; null when all were. */
  @Column(name = "last_session_ends_at")
  private Instant lastSessionEndsAt;

  @Column(name = "on_hold_reason", length = 255)
  private String onHoldReason;

  @Column(columnDefinition = "text")
  private String note;

  @Column(name = "created_at")
  private Instant createdAt;

  @Version
  @Column(nullable = false)
  private long version;

  @PrePersist
  void onCreate() {
    Instant n = Instant.now();
    if (createdAt == null) createdAt = n;
    if (calculatedAt == null) calculatedAt = n;
  }
}
