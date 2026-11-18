package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.Data;

/**
 * Partial update of an organizer voucher: omitted fields keep their value. {@code maxUsage} is an
 * {@link Optional} so that an explicit {@code null} can make the voucher unlimited again.
 */
@Data
public class UpdateVoucherRequest {

  @Pattern(regexp = "^[A-Za-z0-9_-]{3,50}$", message = "VOUCHER_CODE_INVALID")
  private String code;

  @Pattern(regexp = "^(PERCENTAGE|FIXED_AMOUNT)$", message = "VOUCHER_DISCOUNT_INVALID")
  private String discountType;

  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long discountValue;

  @Min(value = 1, message = "VOUCHER_DISCOUNT_INVALID")
  private Long maxDiscountAmount;

  private Instant validFrom;

  private Instant validUntil;

  @SuppressWarnings("OptionalUsedAsFieldOrParameterType")
  private Optional<@Min(value = 1, message = "VOUCHER_LIMIT_INVALID") Integer> maxUsage;

  @Min(value = 1, message = "VOUCHER_LIMIT_INVALID")
  private Integer perAccountLimit;

  @Min(value = 0, message = "VOUCHER_LIMIT_INVALID")
  private Long minOrderAmount;

  private List<@Pattern(regexp = Patterns.UUID, message = "VOUCHER_TICKET_TYPE_INVALID") String>
      ticketTypeIds;

  private Boolean excludeAutomaticOffers;

  /** Parsed {@link #discountType}, or null when omitted. */
  public Voucher.DiscountType discountTypeValue() {
    return discountType == null ? null : Voucher.DiscountType.valueOf(discountType);
  }
}
