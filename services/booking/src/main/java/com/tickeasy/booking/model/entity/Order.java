package com.tickeasy.booking.model.entity;

import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "orders")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Order {
  public enum Status {
    DRAFT,
    PENDING_PAYMENT,
    PAID,
    CANCELLATION_PENDING,
    CANCELLED
  }

  public enum RefundStatus {
    NONE,
    PENDING,
    PARTIALLY_REFUNDED,
    FULLY_REFUNDED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "buyer_account_id", nullable = false)
  private UUID buyerAccountId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "session_start_at", nullable = false)
  private Instant sessionStartAt;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Builder.Default
  @Enumerated(EnumType.STRING)
  @Column(name = "refund_status", nullable = false, length = 30)
  private RefundStatus refundStatus = RefundStatus.NONE;

  @Column(name = "contact_name", length = 255)
  private String contactName;

  @Column(name = "contact_email", length = 255)
  private String contactEmail;

  @Column(name = "contact_phone", length = 50)
  private String contactPhone;

  @Column(name = "subtotal_amount", nullable = false)
  private long subtotalAmount;

  @Column(name = "platform_discount_amount")
  private Long platformDiscountAmount;

  @Column(name = "organizer_discount_amount")
  private Long organizerDiscountAmount;

  @Column(name = "voucher_id")
  private UUID voucherId;

  @Builder.Default
  @Column(name = "voucher_discount_amount", nullable = false)
  private long voucherDiscountAmount = 0;

  @Column(name = "reservation_id", unique = true)
  private UUID reservationId;

  @Column(name = "payment_transaction_id")
  private UUID paymentTransactionId;

  @Builder.Default
  @Column(name = "gateway_payment_fee_amount", nullable = false)
  private long gatewayPaymentFeeAmount = 0L;

  @Column(name = "fee_config_version", length = 50)
  private String feeConfigVersion;

  @Column(name = "payable_amount", nullable = false)
  private long payableAmount;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "refund_policy_snapshot", nullable = false, columnDefinition = "jsonb")
  private RefundPolicySnapshot refundPolicySnapshot;

  @Column(name = "cancelled_at")
  private Instant cancelledAt;

  @Column(name = "paid_at")
  private Instant paidAt;

  @Column(name = "expires_at")
  private Instant expiresAt;

  @Column(name = "created_at")
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
    if (refundStatus == null) refundStatus = RefundStatus.NONE;
  }
}
