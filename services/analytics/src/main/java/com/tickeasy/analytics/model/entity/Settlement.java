package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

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

  @Column(name = "on_hold_reason", length = 255)
  private String onHoldReason;

  @Column(columnDefinition = "text")
  private String note;

  @Column(name = "created_at")
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    Instant n = Instant.now();
    if (createdAt == null) createdAt = n;
    if (calculatedAt == null) calculatedAt = n;
  }
}
