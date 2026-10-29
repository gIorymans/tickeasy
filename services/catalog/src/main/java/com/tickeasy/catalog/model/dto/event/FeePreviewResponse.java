package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import java.util.List;

/**
 * Estimated per-ticket money split for the organizer. Gateway fees are estimates from the platform
 * rate; the actual MoMo fee is recorded at payment time.
 */
public record FeePreviewResponse(
    String currency,
    int platformFeeRateBp,
    Event.FeeSource platformFeeSource,
    boolean platformFeeLocked,
    int gatewayPaymentFeeRateBp,
    String financeConfigVersion,
    List<TicketTypeFee> ticketTypes) {
  /** Fee split of one sale price. */
  public record Breakdown(long price, long platformFee, long gatewayFee, long netAmount) {}

  /** Fee split for a ticket type list price and each of its price tiers. */
  public record TicketTypeFee(
      String ticketTypeId,
      Category.LocalizedString name,
      Breakdown listPrice,
      List<PriceTierFee> priceTiers) {}

  /** Fee split for a discounted price tier. */
  public record PriceTierFee(String priceTierId, Event.PriceTier.Type type, Breakdown price) {}
}
