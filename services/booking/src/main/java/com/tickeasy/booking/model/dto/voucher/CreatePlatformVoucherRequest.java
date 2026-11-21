package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.service.support.VoucherRules;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import lombok.Data;

/**
 * Request payload of a voucher funded by Tickeasy (discount-promotion-business 1.2, 2.2, 3.1). The
 * organizer still receives the list price, so the discount comes out of the platform budget.
 */
@Data
public class CreatePlatformVoucherRequest {

  /** Stored upper case; codes are unique across the platform. */
  @NotBlank(message = "VOUCHER_CODE_INVALID")
  @Pattern(regexp = "^[A-Za-z0-9_-]{3,50}$", message = "VOUCHER_CODE_INVALID")
  private String code;

  /**
   * {@code PERCENTAGE} or {@code FIXED_AMOUNT}; a string so an unknown value gets a voucher code.
   */
  @NotNull(message = "VOUCHER_DISCOUNT_INVALID")
  @Pattern(regexp = "^(PERCENTAGE|FIXED_AMOUNT)$", message = "VOUCHER_DISCOUNT_INVALID")
  private String discountType;

  /** Percent 1-100 for {@code PERCENTAGE}, VND for {@code FIXED_AMOUNT}. */
  @NotNull(message = "VOUCHER_DISCOUNT_INVALID")
  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long discountValue;

  /** VND cap, required for {@code PERCENTAGE} and ignored for {@code FIXED_AMOUNT}. */
  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long maxDiscountAmount;

  /** {@code ALL} (every event), {@code CATEGORY} or {@code EVENT}. */
  @NotNull(message = "VOUCHER_TARGET_INVALID")
  @Pattern(regexp = "^(ALL|CATEGORY|EVENT)$", message = "VOUCHER_TARGET_INVALID")
  private String targetType;

  /** Category ObjectIds for {@code CATEGORY}, event UUIDs for {@code EVENT}; empty for ALL. */
  private List<
          @NotNull(message = "VOUCHER_TARGET_INVALID")
          @Pattern(regexp = VoucherRules.TARGET_ID, message = "VOUCHER_TARGET_INVALID") String>
      targetIds;

  @NotNull(message = "VOUCHER_PERIOD_INVALID")
  private Instant validFrom;

  @NotNull(message = "VOUCHER_PERIOD_INVALID")
  private Instant validUntil;

  /** Total successful uses; required so the platform budget stays bounded. */
  @NotNull(message = "VOUCHER_LIMIT_INVALID")
  @Min(value = 1, message = "VOUCHER_LIMIT_INVALID")
  private Integer maxUsage;

  /** Successful uses allowed per buyer account; 1 when omitted. */
  @Min(value = 1, message = "VOUCHER_LIMIT_INVALID")
  private Integer perAccountLimit;

  /** VND total of the eligible tickets before discount; 0 when omitted. */
  @Min(value = 0, message = "VOUCHER_LIMIT_INVALID")
  private Long minOrderAmount;

  public Voucher.DiscountType discountTypeValue() {
    return Voucher.DiscountType.valueOf(discountType);
  }

  public Voucher.TargetType targetTypeValue() {
    return Voucher.TargetType.valueOf(targetType);
  }
}
