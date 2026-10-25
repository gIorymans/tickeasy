package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(
    name = "refund_batch_items",
    uniqueConstraints = {
      @UniqueConstraint(columnNames = {"refund_request_id", "order_id"}),
      @UniqueConstraint(columnNames = "idempotency_key")
    },
    indexes =
        @Index(
            name = "idx_refund_batch_items_worker",
            columnList = "refund_batch_id,status,created_at"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefundBatchItem {
  public enum Status {
    PENDING,
    WAITING_EXISTING_REFUND,
    PROCESSING,
    RETRY_SCHEDULED,
    SUCCEEDED,
    FAILED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "refund_batch_id", nullable = false)
  private UUID refundBatchId;

  @Column(name = "refund_request_id", nullable = false)
  private UUID refundRequestId;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "target_refund_amount", nullable = false)
  private long targetRefundAmount;

  @Column(name = "previous_refunded_amount", nullable = false)
  private long previousRefundedAmount;

  @Column(name = "refund_amount", nullable = false)
  private long refundAmount;

  @Builder.Default
  @Column(nullable = false, length = 3)
  private String currency = "VND";

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "idempotency_key", nullable = false, length = 255)
  private String idempotencyKey;

  @Column(name = "payment_refund_id")
  private UUID paymentRefundId;

  @Column(name = "payment_attempt_count", nullable = false)
  private int paymentAttemptCount;

  @Column(name = "manual_retry_count", nullable = false)
  private int manualRetryCount;

  @Column(name = "next_retry_at")
  private Instant nextRetryAt;

  @Column(name = "processing_started_at")
  private Instant processingStartedAt;

  @Column(name = "succeeded_at")
  private Instant succeededAt;

  @Column(name = "failed_at")
  private Instant failedAt;

  @Column(name = "last_error_code", length = 100)
  private String lastErrorCode;

  @Column(name = "last_error_message", length = 500)
  private String lastErrorMessage;

  @Version
  @Column(nullable = false)
  private long version;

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
