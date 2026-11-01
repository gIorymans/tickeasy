package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import java.time.Instant;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;

/** One order that used a voucher (booking {@code voucher_usages}). */
@Value
@Builder
public class VoucherUsageResponse {
  UUID id;
  UUID orderId;
  UUID accountId;
  long discountAmount;
  String currency;
  Voucher.SponsorType sponsorType;
  Instant usedAt;
}
