package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import java.time.Instant;
import java.util.List;

/** Stable JSON shape for a ticket type and its automatic price tiers. */
public record TicketTypeResponse(
    String id,
    Category.LocalizedString name,
    Long price,
    String currency,
    Integer totalQuantity,
    Event.SeatType seatType,
    List<String> zones,
    Integer maxPerOrder,
    Instant saleStartAt,
    Instant saleEndAt,
    List<PriceTierResponse> priceTiers) {
  /** Converts the embedded Mongo model to a JSON response. */
  public static TicketTypeResponse from(Event.TicketClass value) {
    return new TicketTypeResponse(
        value.getId().toHexString(),
        value.getName(),
        value.getPrice(),
        "VND",
        value.getTotalQuantity(),
        value.getSeatType(),
        value.getZones(),
        value.getMaxPerOrder(),
        value.getSaleStartAt(),
        value.getSaleEndAt(),
        value.getPriceTiers() == null
            ? List.of()
            : value.getPriceTiers().stream().map(PriceTierResponse::from).toList());
  }

  /** JSON shape for a time or quantity based discounted price. */
  public record PriceTierResponse(
      String id,
      Event.PriceTier.Type type,
      Long price,
      String currency,
      Instant startsAt,
      Instant endsAt,
      Integer quantity) {
    /** Converts the embedded Mongo model to a JSON response. */
    public static PriceTierResponse from(Event.PriceTier value) {
      return new PriceTierResponse(
          value.getId().toHexString(),
          value.getType(),
          value.getPrice(),
          "VND",
          value.getStartsAt(),
          value.getEndsAt(),
          value.getQuantity());
    }
  }
}
