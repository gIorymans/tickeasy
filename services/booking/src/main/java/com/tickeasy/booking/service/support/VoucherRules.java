package com.tickeasy.booking.service.support;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;

/**
 * Rules shared by organizer and platform vouchers (discount-promotion-business 1.2, 3.1, 3.3), so
 * both management APIs validate and report a voucher the same way.
 */
public final class VoucherRules {

  public static final String CURRENCY = "VND";

  private static final Pattern OBJECT_ID = Pattern.compile("^[0-9a-fA-F]{24}$");
  private static final long MAX_PERCENT = 100;

  /** Name PostgreSQL gave the {@code UNIQUE} constraint on {@code vouchers.code} in V001. */
  private static final String CODE_UNIQUE_CONSTRAINT = "vouchers_code_key";

  private VoucherRules() {}

  /** Codes are compared and stored upper case. */
  public static String normalizeCode(String code) {
    return code.trim().toUpperCase(Locale.ROOT);
  }

  /** Lower-cased ObjectIds without duplicates, in request order; null becomes an empty list. */
  public static List<String> normalizeIds(List<String> ids) {
    if (ids == null) {
      return new ArrayList<>();
    }
    LinkedHashSet<String> unique = new LinkedHashSet<>();
    ids.forEach(id -> unique.add(id.toLowerCase(Locale.ROOT)));
    return new ArrayList<>(unique);
  }

  /**
   * A percentage is at most 100 and always has a cap to bound the budget (rule 1.2); the cap is
   * dropped for a fixed amount.
   *
   * @throws BusinessException {@code VOUCHER_DISCOUNT_INVALID}
   */
  public static void validateDiscount(Voucher voucher) {
    if (voucher.getDiscountType() == Voucher.DiscountType.PERCENTAGE) {
      if (voucher.getDiscountValue() > MAX_PERCENT) {
        throw new BusinessException(
            ErrorCode.VOUCHER_DISCOUNT_INVALID, "A percentage discount must be between 1 and 100");
      }
      if (voucher.getMaxDiscountAmount() == null) {
        throw new BusinessException(
            ErrorCode.VOUCHER_DISCOUNT_INVALID,
            "maxDiscountAmount is required for a percentage discount");
      }
    } else {
      voucher.setMaxDiscountAmount(null);
    }
  }

  /**
   * Both bounds are required and ordered; {@code requireFutureEnd} is set when the end date is new,
   * so other fields of an expired voucher can still be corrected.
   *
   * @throws BusinessException {@code VOUCHER_PERIOD_INVALID}
   */
  public static void validatePeriod(Voucher voucher, Instant now, boolean requireFutureEnd) {
    if (voucher.getValidFrom() == null || voucher.getValidUntil() == null) {
      throw new BusinessException(ErrorCode.VOUCHER_PERIOD_INVALID);
    }
    if (!voucher.getValidFrom().isBefore(voucher.getValidUntil())) {
      throw new BusinessException(
          ErrorCode.VOUCHER_PERIOD_INVALID, "validFrom must be before validUntil");
    }
    if (requireFutureEnd && !voucher.getValidUntil().isAfter(now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_PERIOD_INVALID, "validUntil must be in the future");
    }
  }

  /**
   * The total limit cannot drop below the uses already counted.
   *
   * @throws BusinessException {@code VOUCHER_LIMIT_INVALID}
   */
  public static void validateUsageLimit(Voucher voucher) {
    if (voucher.getMaxUsage() != null && voucher.getMaxUsage() < voucher.getUsedCount()) {
      throw new BusinessException(
          ErrorCode.VOUCHER_LIMIT_INVALID,
          "maxUsage cannot be below the " + voucher.getUsedCount() + " uses so far");
    }
  }

  /**
   * Fails when another voucher holds the code; {@code exceptId} is the voucher being edited, or
   * null on creation.
   *
   * @throws BusinessException {@code VOUCHER_CODE_TAKEN}
   */
  public static void ensureCodeAvailable(VoucherRepository repository, String code, UUID exceptId) {
    boolean taken =
        exceptId == null
            ? repository.existsByCode(code)
            : repository.existsByCodeAndIdNot(code, exceptId);
    if (taken) {
      throw new BusinessException(ErrorCode.VOUCHER_CODE_TAKEN);
    }
  }

  /**
   * Saves and flushes so a code taken by a concurrent request surfaces here as a violation of the
   * unique constraint, instead of failing at commit.
   *
   * @throws BusinessException {@code VOUCHER_CODE_TAKEN}
   */
  public static Voucher save(VoucherRepository repository, Voucher voucher) {
    try {
      return repository.saveAndFlush(voucher);
    } catch (DataIntegrityViolationException e) {
      String cause = String.valueOf(e.getMostSpecificCause().getMessage());
      if (cause.contains(CODE_UNIQUE_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.VOUCHER_CODE_TAKEN);
      }
      throw e;
    }
  }

  /**
   * {@code ACTIVE} to {@code PAUSED}; pausing a paused voucher changes nothing.
   *
   * @return false when the voucher was already paused
   * @throws BusinessException {@code VOUCHER_STATUS_TRANSITION_INVALID} for a draft or an expired
   *     voucher
   */
  public static boolean pause(Voucher voucher, Instant now) {
    if (voucher.getStatus() == VoucherStatus.PAUSED) {
      return false;
    }
    if (voucher.getStatus() == VoucherStatus.DRAFT) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID, "A draft voucher cannot be paused");
    }
    if (isExpired(voucher, now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID, "An expired voucher cannot be paused");
    }
    voucher.setStatus(VoucherStatus.PAUSED);
    return true;
  }

  /**
   * {@code DRAFT} or {@code PAUSED} to {@code ACTIVE}; activating an active voucher changes
   * nothing.
   *
   * @return false when the voucher was already active
   * @throws BusinessException {@code VOUCHER_STATUS_TRANSITION_INVALID} when it has expired or has
   *     no uses left
   */
  public static boolean activate(Voucher voucher, Instant now) {
    if (voucher.getStatus() == VoucherStatus.ACTIVE) {
      return false;
    }
    if (isExpired(voucher, now)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID,
          "The voucher has expired; move validUntil forward before activating it");
    }
    if (isExhausted(voucher)) {
      throw new BusinessException(
          ErrorCode.VOUCHER_STATUS_TRANSITION_INVALID,
          "The voucher has no uses left; raise maxUsage before activating it");
    }
    voucher.setStatus(VoucherStatus.ACTIVE);
    return true;
  }

  /**
   * Draft stays draft; otherwise expiry wins over exhaustion, which wins over the stored status.
   */
  public static VoucherStatus displayStatus(Voucher voucher, Instant now) {
    if (voucher.getStatus() == VoucherStatus.DRAFT) return VoucherStatus.DRAFT;
    if (isExpired(voucher, now)) return VoucherStatus.EXPIRED;
    if (isExhausted(voucher)) return VoucherStatus.EXHAUSTED;
    return voucher.getStatus();
  }

  public static boolean isExpired(Voucher voucher, Instant now) {
    return voucher.getValidUntil() != null && !voucher.getValidUntil().isAfter(now);
  }

  public static boolean isExhausted(Voucher voucher) {
    return voucher.getMaxUsage() != null && voucher.getUsedCount() >= voucher.getMaxUsage();
  }

  /**
   * Parses a voucher id from the path; a malformed id cannot exist, so it is reported as not found.
   *
   * @throws BusinessException {@code VOUCHER_NOT_FOUND}
   */
  public static UUID parseVoucherId(String voucherId) {
    try {
      return UUID.fromString(voucherId);
    } catch (IllegalArgumentException | NullPointerException e) {
      throw new BusinessException(ErrorCode.VOUCHER_NOT_FOUND);
    }
  }

  /**
   * Checks a Catalog event id (MongoDB ObjectId) and returns it lower case.
   *
   * @throws BusinessException {@code VOUCHER_EVENT_ID_INVALID}
   */
  public static String requireEventId(String eventId) {
    if (eventId == null || !OBJECT_ID.matcher(eventId).matches()) {
      throw new BusinessException(ErrorCode.VOUCHER_EVENT_ID_INVALID);
    }
    return eventId.toLowerCase(Locale.ROOT);
  }
}
