package com.tickeasy.booking.model.entity;

import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.model.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "vouchers", uniqueConstraints = @UniqueConstraint(columnNames = "code"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Voucher extends AuditableEntity {
  public enum SponsorType {
    ORGANIZER,
    PLATFORM
  }

  public enum DiscountType {
    PERCENTAGE,
    FIXED_AMOUNT
  }

  /** Where a platform voucher applies (discount-promotion-business 2.2). */
  public enum TargetType {
    ALL,
    CATEGORY,
    EVENT
  }

  /** Catalog event id of an organizer voucher; null for platform vouchers. */
  @Column(name = "event_id")
  private UUID eventId;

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
  @Column(name = "ticket_type_ids", nullable = false, columnDefinition = "uuid[]")
  private List<UUID> ticketTypeIds = new ArrayList<>();

  /** Not combinable with early bird or quantity based prices (business rule 3.2). */
  @Column(name = "exclude_automatic_offers", nullable = false)
  private boolean excludeAutomaticOffers;

  /** Scope of a platform voucher; null for organizer vouchers, which use {@link #eventId}. */
  @Enumerated(EnumType.STRING)
  @Column(name = "target_type", length = 20)
  private TargetType targetType;

  /**
   * Catalog category ids (ObjectIds) of a {@code CATEGORY} or event ids (UUID text) of an {@code
   * EVENT} platform voucher.
   */
  @Builder.Default
  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "target_ids", nullable = false, columnDefinition = "varchar(36)[]")
  private List<String> targetIds = new ArrayList<>();

  @Column(name = "valid_from")
  private Instant validFrom;

  @Column(name = "valid_until")
  private Instant validUntil;

  /** Only {@code DRAFT}, {@code ACTIVE} and {@code PAUSED} are stored. */
  @Builder.Default
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private VoucherStatus status = VoucherStatus.DRAFT;

  @Version
  @Column(nullable = false)
  private long version;
}
