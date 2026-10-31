package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.VoucherStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;

/** API representation of an organizer voucher. */
@Value
@Builder
public class VoucherResponse {

  /** Whole event, or only the listed ticket types. */
  public enum Scope {
    EVENT,
    TICKET_TYPES
  }

  UUID id;
  String eventId;
  String code;
  Voucher.SponsorType sponsorType;
  Voucher.DiscountType discountType;
  long discountValue;
  Long maxDiscountAmount;
  String currency;
  Instant validFrom;
  Instant validUntil;
  Integer maxUsage;
  int usedCount;
  int perAccountLimit;
  long minOrderAmount;
  Scope scope;
  List<String> ticketTypeIds;
  boolean excludeAutomaticOffers;
  VoucherStatus status;
  Instant createdAt;
  Instant updatedAt;
}
