package com.tickeasy.payment.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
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
    name = "refunds",
    uniqueConstraints = @UniqueConstraint(columnNames = "idempotency_key"),
    indexes = {
      @Index(name = "idx_refunds_retry", columnList = "status,next_retry_at"),
      @Index(name = "idx_refunds_batch", columnList = "refund_batch_id")
    })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Refund {
  public enum SourceType {
    BUYER_ORDER_CANCELLATION,
    ORGANIZER_CANCELLATION,
    LATE_PAYMENT_RECOVERY
  }

  public enum Status {
    PENDING,
    WAITING_PROVIDER_CONFIRMATION,
    SUCCESS,
    FAILED,
    SUPERSEDED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "transaction_id", nullable = false)
  private UUID transactionId;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "order_cancellation_id")
  private UUID orderCancellationId;

  @Column(name = "refund_request_id")
  private UUID refundRequestId;

  @Column(name = "refund_batch_id")
  private UUID refundBatchId;

  @Enumerated(EnumType.STRING)
  @Column(name = "source_type", nullable = false, length = 50)
  private SourceType sourceType;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private PaymentMethod.Provider provider;

  @Column(name = "refund_amount", nullable = false)
  private long refundAmount;

  @Builder.Default
  @Column(nullable = false, length = 3)
  private String currency = "VND";

  @Column(name = "gateway_fee_rate_bp", nullable = false)
  private int gatewayFeeRateBp;

  @Column(name = "fee_config_version", nullable = false, length = 50)
  private String feeConfigVersion;

  @Column(name = "gateway_fee_amount", nullable = false)
  private long gatewayFeeAmount;

  @Column(name = "net_refund_amount", nullable = false)
  private long netRefundAmount;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "idempotency_key", nullable = false, length = 255)
  private String idempotencyKey;

  @Column(name = "provider_refund_id", length = 100)
  private String providerRefundId;

  @Column(name = "reason_type", nullable = false, length = 50)
  private String reasonType;

  @Column(length = 255)
  private String reason;

  @Column(name = "attempt_count", nullable = false)
  private int attemptCount;

  @Column(name = "max_attempts", nullable = false)
  private int maxAttempts;

  @Column(name = "next_retry_at")
  private Instant nextRetryAt;

  @Column(name = "last_attempt_at")
  private Instant lastAttemptAt;

  @Column(name = "last_error_code", length = 100)
  private String lastErrorCode;

  @Column(name = "last_error_message", length = 500)
  private String lastErrorMessage;

  @Column(name = "superseded_by_refund_id")
  private UUID supersededByRefundId;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Column(name = "completed_at")
  private Instant completedAt;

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
