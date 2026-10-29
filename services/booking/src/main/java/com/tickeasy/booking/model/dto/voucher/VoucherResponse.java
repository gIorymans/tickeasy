package com.tickeasy.booking.model.dto.voucher;

import com.tickeasy.booking.model.entity.Voucher;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.Builder;
import lombok.Value;

/** API representation of an organizer voucher. */
@Value
@Builder
public class VoucherResponse {

  /** Lifecycle shown to organizers (business rule 3.3); the last two are derived. */
  public enum Status {
    DRAFT,
    ACTIVE,
    PAUSED,
    EXHAUSTED,
    EXPIRED
  }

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
  Status status;
  Instant createdAt;
  Instant updatedAt;
}
