package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
    name = "refund_batches",
    uniqueConstraints = @UniqueConstraint(columnNames = "refund_request_id"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RefundBatch {
  public enum Status {
    PREPARING,
    PROCESSING,
    COMPLETED,
    COMPLETED_WITH_FAILURES
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "refund_request_id", nullable = false)
  private UUID refundRequestId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "session_ids", nullable = false, columnDefinition = "uuid[]")
  private UUID[] sessionIds;

  @Column(name = "reason_type", nullable = false, length = 50)
  private String reasonType;

  @Column(name = "fee_config_version", nullable = false, length = 50)
  private String feeConfigVersion;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "total_items", nullable = false)
  private int totalItems;

  @Column(name = "total_target_refund_amount", nullable = false)
  private long totalTargetRefundAmount;

  @Column(name = "total_additional_refund_amount", nullable = false)
  private long totalAdditionalRefundAmount;

  @Builder.Default
  @Column(nullable = false, length = 3)
  private String currency = "VND";

  @Column(name = "prepared_at")
  private Instant preparedAt;

  @Column(name = "started_at")
  private Instant startedAt;

  @Column(name = "completed_at")
  private Instant completedAt;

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
