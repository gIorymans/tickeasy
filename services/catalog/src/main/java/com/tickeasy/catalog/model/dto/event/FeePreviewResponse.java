package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import java.util.List;

/**
 * Estimated per-ticket money split for the organizer. Gateway fees are estimates from the platform
 * rate; the actual MoMo fee is recorded at payment time.
 */
public record FeePreviewResponse(
    String currency,
    int platformFeeRateBp,
    FeeSource platformFeeSource,
    boolean platformFeeLocked,
    int gatewayPaymentFeeRateBp,
    String financeConfigVersion,
    List<TicketTypeFee> ticketTypes) {
  /** Fee split of one sale price. */
  public record Breakdown(long price, long platformFee, long gatewayFee, long netAmount) {}

  /** Fee split for a ticket type list price and each of its price tiers. */
  public record TicketTypeFee(
      String ticketTypeId,
      LocalizedText name,
      Breakdown listPrice,
      List<PriceTierFee> priceTiers) {}

  /** Fee split for a discounted price tier. */
  public record PriceTierFee(String priceTierId, PriceTierType type, Breakdown price) {}
}
