package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "voucher_usages")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class VoucherUsage {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "voucher_id", nullable = false)
  private UUID voucherId;

  @Column(name = "account_id", nullable = false)
  private UUID accountId;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "discount_amount", nullable = false)
  private long discountAmount;

  @Enumerated(EnumType.STRING)
  @Column(name = "sponsor_type", nullable = false, length = 50)
  private Voucher.SponsorType sponsorType;

  @Column(name = "used_at")
  private Instant usedAt;

  @PrePersist
  void onCreate() {
    if (usedAt == null) usedAt = Instant.now();
  }
}
