package com.tickeasy.booking.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(
    name = "order_cancellations",
    uniqueConstraints = {
      @UniqueConstraint(columnNames = "order_id"),
      @UniqueConstraint(columnNames = "idempotency_key")
    })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderCancellation {
  public enum Status {
    PENDING,
    PROCESSING,
    COMPLETED,
    REJECTED,
    FAILED,
    SUPERSEDED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "requested_by", nullable = false)
  private UUID requestedBy;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(length = 255)
  private String reason;

  @Column(name = "applied_min_hours_before_session")
  private Integer appliedMinHoursBeforeSession;

  @Column(name = "refund_rate_bp", nullable = false)
  private int refundRateBp;

  @Column(name = "refund_base_amount", nullable = false)
  private long refundBaseAmount;

  @Column(name = "refund_amount", nullable = false)
  private long refundAmount;

  @Column(name = "retained_amount", nullable = false)
  private long retainedAmount;

  @Column(name = "payment_refund_id")
  private UUID paymentRefundId;

  @Builder.Default
  @Column(name = "gateway_refund_fee_amount", nullable = false)
  private long gatewayRefundFeeAmount = 0L;

  @Column(name = "fee_config_version", length = 50)
  private String feeConfigVersion;

  @Column(name = "idempotency_key", nullable = false, length = 255)
  private String idempotencyKey;

  @Column(name = "failure_code", length = 100)
  private String failureCode;

  @Column(name = "requested_at", nullable = false)
  private Instant requestedAt;

  @Column(name = "completed_at")
  private Instant completedAt;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @PrePersist
  void onCreate() {
    Instant n = Instant.now();
    if (createdAt == null) createdAt = n;
    if (updatedAt == null) updatedAt = n;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }
}
