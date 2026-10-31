package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.VoucherStatus;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Instant;
import java.util.Locale;
import org.springframework.data.jpa.domain.Specification;

/** Query filters on vouchers, mirroring how the status shown to users is derived. */
public final class VoucherSpecifications {

  private static final char LIKE_ESCAPE = '\\';

  private VoucherSpecifications() {}

  public static Specification<Voucher> sponsoredBy(Voucher.SponsorType sponsorType) {
    return (root, query, cb) -> cb.equal(root.get("sponsorType"), sponsorType);
  }

  public static Specification<Voucher> targetType(Voucher.TargetType targetType) {
    return (root, query, cb) -> cb.equal(root.get("targetType"), targetType);
  }

  /** Case-insensitive substring of the code; codes are stored upper case. */
  public static Specification<Voucher> codeContains(String keyword) {
    String pattern = "%" + escapeLike(keyword.trim().toUpperCase(Locale.ROOT)) + "%";
    return (root, query, cb) -> cb.like(root.get("code"), pattern, LIKE_ESCAPE);
  }

  /**
   * Vouchers whose derived status as of {@code now} is {@code status}, with the same precedence as
   * {@code VoucherRules.displayStatus}: draft, then expired, then exhausted, then the stored one.
   */
  public static Specification<Voucher> hasStatus(VoucherStatus status, Instant now) {
    return (root, query, cb) -> {
      Predicate draft = cb.equal(root.get("status"), VoucherStatus.DRAFT);
      Predicate expired = cb.lessThanOrEqualTo(root.<Instant>get("validUntil"), now);
      return switch (status) {
        case DRAFT -> draft;
        case EXPIRED -> cb.and(cb.not(draft), expired);
        case EXHAUSTED -> cb.and(cb.not(draft), cb.not(expired), exhausted(root, cb));
        case ACTIVE, PAUSED ->
            cb.and(
                cb.equal(root.get("status"), status), cb.not(expired), cb.not(exhausted(root, cb)));
      };
    };
  }

  private static Predicate exhausted(Root<Voucher> root, CriteriaBuilder cb) {
    return cb.and(
        cb.isNotNull(root.get("maxUsage")),
        cb.greaterThanOrEqualTo(root.<Integer>get("usedCount"), root.<Integer>get("maxUsage")));
  }

  private static String escapeLike(String value) {
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }
}
