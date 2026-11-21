package com.tickeasy.booking.model.entity;

import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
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

  /** Discount of the applied voucher alone, recorded in voucher_usages once the order is paid. */
  @Builder.Default
  @Column(name = "voucher_discount_amount", nullable = false)
  private long voucherDiscountAmount = 0;

  /** Reservation (Redis hold) the order was created from; its seat locks belong to this id. */
  @Column(name = "reservation_id", unique = true)
  private UUID reservationId;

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
  }
}
