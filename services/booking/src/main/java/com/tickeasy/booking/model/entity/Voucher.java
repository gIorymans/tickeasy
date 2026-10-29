package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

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

  /** Stored lifecycle; exhausted and expired are derived from usage and validity. */
  public enum Status {
    DRAFT,
    ACTIVE,
    PAUSED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  /** Catalog event id (MongoDB ObjectId); null for a platform-wide voucher. */
  @Column(name = "event_id", length = 24)
  private String eventId;

  /** Identity organization that owns the voucher; null for platform vouchers. */
  @Column(name = "org_id")
  private UUID orgId;

  @Column(nullable = false, length = 50)
  private String code;

  @Enumerated(EnumType.STRING)
  @Column(name = "sponsor_type", nullable = false, length = 50)
  private SponsorType sponsorType;

  @Enumerated(EnumType.STRING)
  @Column(name = "discount_type", nullable = false, length = 50)
  private DiscountType discountType;

  /** Percent (1-100) for {@code PERCENTAGE}, VND for {@code FIXED_AMOUNT}. */
  @Column(name = "discount_value", nullable = false)
  private long discountValue;

  /** VND cap of a percentage discount; null for a fixed amount. */
  @Column(name = "max_discount_amount")
  private Long maxDiscountAmount;

  /** Null means unlimited. */
  @Column(name = "max_usage")
  private Integer maxUsage;

  @Builder.Default
  @Column(name = "used_count", nullable = false)
  private int usedCount = 0;

  @Builder.Default
  @Column(name = "per_account_limit", nullable = false)
  private int perAccountLimit = 1;

  @Builder.Default
  @Column(name = "min_order_amount", nullable = false)
  private long minOrderAmount = 0;

  /** Catalog ticket type ids the voucher is limited to; empty means the whole event. */
  @Builder.Default
  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "ticket_type_ids", nullable = false, columnDefinition = "varchar(24)[]")
  private List<String> ticketTypeIds = new ArrayList<>();

  /** Not combinable with early bird or quantity based prices (business rule 3.2). */
  @Column(name = "exclude_automatic_offers", nullable = false)
  private boolean excludeAutomaticOffers;

  @Column(name = "valid_from")
  private Instant validFrom;

  @Column(name = "valid_until")
  private Instant validUntil;

  @Builder.Default
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private Status status = Status.DRAFT;

  @Column(name = "created_by", updatable = false)
  private UUID createdBy;

  @Column(name = "updated_by")
  private UUID updatedBy;

  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;

  @Version
  @Column(nullable = false)
  private long version;

  @PrePersist
  void onCreate() {
    Instant now = Instant.now();
    createdAt = now;
    updatedAt = now;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = Instant.now();
  }
}
