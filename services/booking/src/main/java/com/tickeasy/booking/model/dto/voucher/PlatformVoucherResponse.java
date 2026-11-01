package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.VoucherStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;

/** API representation of a voucher funded by Tickeasy. */
@Value
@Builder
public class PlatformVoucherResponse {
  UUID id;
  String code;
  Voucher.SponsorType sponsorType;
  Voucher.DiscountType discountType;
  long discountValue;
  Long maxDiscountAmount;
  String currency;
  Voucher.TargetType targetType;
  List<String> targetIds;
  Instant validFrom;
  Instant validUntil;
  Integer maxUsage;
  int usedCount;
  int perAccountLimit;
  long minOrderAmount;
  VoucherStatus status;

  /** Discount Tickeasy has paid on every use so far, VND. */
  long budgetSpent;

  UUID createdBy;
  UUID updatedBy;
  Instant createdAt;
  Instant updatedAt;
}
