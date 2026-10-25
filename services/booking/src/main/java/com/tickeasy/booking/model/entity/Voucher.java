package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "vouchers", uniqueConstraints = @UniqueConstraint(columnNames = "code"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Voucher {
  public enum SponsorType {
    ORGANIZER,
    PLATFORM
  }

  public enum DiscountType {
    PERCENTAGE,
    FIXED_AMOUNT
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "event_id")
  private UUID eventId;

  @Column(nullable = false, length = 50)
  private String code;

  @Enumerated(EnumType.STRING)
  @Column(name = "sponsor_type", nullable = false, length = 50)
  private SponsorType sponsorType;

  @Enumerated(EnumType.STRING)
  @Column(name = "discount_type", nullable = false, length = 50)
  private DiscountType discountType;

  @Column(name = "discount_value", nullable = false)
  private long discountValue;

  @Column(name = "max_usage")
  private Integer maxUsage;

  @Column(name = "used_count")
  private Integer usedCount;

  @Column(name = "valid_from")
  private Instant validFrom;

  @Column(name = "valid_until")
  private Instant validUntil;

  @Column(name = "is_active")
  private Boolean active;
}
