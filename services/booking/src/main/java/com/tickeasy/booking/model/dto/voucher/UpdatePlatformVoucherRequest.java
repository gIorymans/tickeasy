package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.service.support.VoucherRules;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import lombok.Data;

/**
 * Partial update of a platform voucher: omitted fields keep their value. The merged voucher is
 * validated as on creation.
 */
@Data
public class UpdatePlatformVoucherRequest {

  /** Only a draft may change its code; buyers may already hold the code of a published one. */
  @Pattern(regexp = "^[A-Za-z0-9_-]{3,50}$", message = "VOUCHER_CODE_INVALID")
  private String code;

  @Pattern(regexp = "^(PERCENTAGE|FIXED_AMOUNT)$", message = "VOUCHER_DISCOUNT_INVALID")
  private String discountType;

  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long discountValue;

  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long maxDiscountAmount;

  @Pattern(regexp = "^(ALL|CATEGORY|EVENT)$", message = "VOUCHER_TARGET_INVALID")
  private String targetType;

  /** Replaces the whole list when given; send {@code []} together with {@code targetType: ALL}. */
  private List<
          @NotNull(message = "VOUCHER_TARGET_INVALID")
          @Pattern(regexp = VoucherRules.TARGET_ID, message = "VOUCHER_TARGET_INVALID") String>
      targetIds;

  private Instant validFrom;

  private Instant validUntil;

  /** Cannot drop below the uses so far. */
  @Min(value = 1, message = "VOUCHER_LIMIT_INVALID")
  private Integer maxUsage;

  @Min(value = 1, message = "VOUCHER_LIMIT_INVALID")
  private Integer perAccountLimit;

  @Min(value = 0, message = "VOUCHER_LIMIT_INVALID")
  private Long minOrderAmount;

  /** Parsed {@link #discountType}, or null when omitted. */
  public Voucher.DiscountType discountTypeValue() {
    return discountType == null ? null : Voucher.DiscountType.valueOf(discountType);
  }

  /** Parsed {@link #targetType}, or null when omitted. */
  public Voucher.TargetType targetTypeValue() {
    return targetType == null ? null : Voucher.TargetType.valueOf(targetType);
  }
}
