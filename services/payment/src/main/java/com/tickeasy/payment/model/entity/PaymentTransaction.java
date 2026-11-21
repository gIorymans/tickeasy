package com.tickeasy.payment.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(
    name = "payment_transactions",
    uniqueConstraints = {
      @UniqueConstraint(columnNames = {"provider", "provider_trans_id"}),
      @UniqueConstraint(columnNames = "idempotency_key")
    })
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PaymentTransaction {
  public enum Status {
    PENDING,
    SUCCESS,
    FAILED,
    CANCELLED,
    EXPIRED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "buyer_account_id", nullable = false)
  private UUID buyerAccountId;

  @Column(name = "method_code", nullable = false, length = 50)
  private String methodCode;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private PaymentMethod.Provider provider;

  @Column(nullable = false)
  private long amount;

  @Column(name = "gateway_fee_rate_bp", nullable = false)
  private int gatewayFeeRateBp;

  @Column(name = "fee_config_version", nullable = false, length = 50)
  private String feeConfigVersion;

  @Column(name = "gateway_fee_amount", nullable = false)
  private long gatewayFeeAmount;

  @Column(name = "net_amount", nullable = false)
  private long netAmount;

  @Column(length = 10)
  private String currency;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "provider_trans_id", length = 100)
  private String providerTransId;

  @Column(name = "pay_url", columnDefinition = "text")
  private String payUrl;

  @Column(name = "qr_code_url", columnDefinition = "text")
  private String qrCodeUrl;

  @Column(name = "deeplink", columnDefinition = "text")
  private String deeplink;

  @Column(name = "idempotency_key", length = 255)
  private String idempotencyKey;

  @Column(name = "failure_reason", length = 255)
  private String failureReason;

  @Column(name = "expires_at")
  private Instant expiresAt;

  @Column(name = "paid_at")
  private Instant paidAt;

  @Column(name = "created_at")
  private Instant createdAt;

  @Column(name = "updated_at")
  private Instant updatedAt;

  @PrePersist
  void onCreate() {
    Instant now = Instant.now();
    if (createdAt == null) createdAt = now;
    if (updatedAt == null) updatedAt = now;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }
}
