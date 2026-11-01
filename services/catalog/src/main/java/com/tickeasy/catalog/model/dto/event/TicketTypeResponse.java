package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;

/** Stable JSON shape for a ticket type and its automatic price tiers. */
public record TicketTypeResponse(
    String id,
    LocalizedText name,
    Long price,
    String currency,
    Integer totalQuantity,
    SeatType seatType,
    List<String> zones,
    Integer maxPerOrder,
    Instant saleStartAt,
    Instant saleEndAt,
    List<PriceTierResponse> priceTiers) {

  /** JSON shape for a time or quantity based discounted price. */
  public record PriceTierResponse(
      String id,
      PriceTierType type,
      Long price,
      String currency,
      Instant startsAt,
      Instant endsAt,
      Integer quantity) {}
}
