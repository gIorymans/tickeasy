package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
    name = "settlement_financial_facts",
    uniqueConstraints = @UniqueConstraint(columnNames = "source_event_id"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementFinancialFact {
  public enum Type {
    ORDER_PAID,
    ORDER_CANCELLED,
    ORGANIZER_REFUND_COMPLETED,
    SYSTEM_REFUND_COMPLETED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "source_event_id", nullable = false)
  private UUID sourceEventId;

  @Enumerated(EnumType.STRING)
  @Column(name = "fact_type", nullable = false, length = 50)
  private Type factType;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "session_name", nullable = false, length = 255)
  private String sessionName;

  @Column(name = "session_start_at", nullable = false)
  private Instant sessionStartAt;

  @Column(name = "voucher_id")
  private UUID voucherId;

  @Column(name = "payment_transaction_id")
  private UUID paymentTransactionId;

  @Column(name = "order_cancellation_id")
  private UUID orderCancellationId;

  @Column(name = "refund_request_id")
  private UUID refundRequestId;

  @Column(name = "refund_batch_id")
  private UUID refundBatchId;

  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "refund_ids", columnDefinition = "uuid[]")
  private UUID[] refundIds;

  @Column(name = "gross_amount", nullable = false)
  private long grossAmount;

  @Column(name = "organizer_discount_amount", nullable = false)
  private long organizerDiscountAmount;

  @Column(name = "platform_discount_amount", nullable = false)
  private long platformDiscountAmount;

  @Column(name = "payable_amount", nullable = false)
  private long payableAmount;

  @Column(name = "platform_subsidy_amount", nullable = false)
  private long platformSubsidyAmount;

  @Column(name = "platform_fee_amount", nullable = false)
  private long platformFeeAmount;

  @Column(name = "gateway_payment_fee_amount", nullable = false)
  private long gatewayPaymentFeeAmount;

  @Column(name = "refunded_amount", nullable = false)
  private long refundedAmount;

  @Column(name = "retained_amount", nullable = false)
  private long retainedAmount;

  @Column(name = "gateway_refund_fee_amount", nullable = false)
  private long gatewayRefundFeeAmount;

  @Column(name = "organizer_liability_amount", nullable = false)
  private long organizerLiabilityAmount;

  @Column(name = "refund_reason_type", length = 100)
  private String refundReasonType;

  @Column(name = "cancellation_reason_type", length = 100)
  private String cancellationReasonType;

  @Column(name = "fee_config_version", nullable = false, length = 50)
  private String feeConfigVersion;

  @Builder.Default
  @Column(nullable = false, length = 10)
  private String currency = "VND";

  @Column(name = "occurred_at", nullable = false)
  private Instant occurredAt;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
