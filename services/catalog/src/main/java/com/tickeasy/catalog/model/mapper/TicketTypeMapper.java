package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.CreateTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.SeatType;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps embedded ticket types and price tiers to API representations and requests to documents. */
@Component
@RequiredArgsConstructor
public class TicketTypeMapper {
  private static final String CURRENCY = "VND";

  private final LocalizedTextMapper texts;

  /** Builds a ticket type without price tiers or group discounts. */
  public Event.TicketClass toNewTicketClass(CreateTicketTypeRequest request) {
    return Event.TicketClass.builder()
        .id(UUID.randomUUID().toString())
        .name(texts.toTrimmedEntity(request.getName()))
        .price(request.getPrice())
        .totalQuantity(request.getTotalQuantity())
        .seatType(SeatType.valueOf(request.getSeatType()))
        .zones(List.copyOf(request.getZones()))
        .maxPerOrder(request.getMaxPerOrder())
        .saleStartAt(request.getSaleStartAt())
        .saleEndAt(request.getSaleEndAt())
        .priceTiers(new ArrayList<>())
        .build();
  }

  /** Maps validated localized request text for a partial ticket-type update. */
  public com.tickeasy.catalog.model.entity.Category.LocalizedString toLocalizedText(
      com.tickeasy.catalog.model.dto.event.LocalizedTextRequest request) {
    return texts.toTrimmedEntity(request);
  }

  /** Converts identifiers explicitly rather than serializing BSON objects. */
  public TicketTypeResponse toResponse(Event.TicketClass ticket) {
    return new TicketTypeResponse(
        ticket.getId(),
        texts.toResponse(ticket.getName()),
        ticket.getPrice(),
        CURRENCY,
        ticket.getTotalQuantity(),
        ticket.getSeatType(),
        ticket.getZones(),
        ticket.getMaxPerOrder(),
        ticket.getSaleStartAt(),
        ticket.getSaleEndAt(),
        ticket.getPriceTiers() == null
            ? List.of()
            : ticket.getPriceTiers().stream().map(this::toResponse).toList());
  }

  /** Converts one price tier of a ticket type. */
  public PriceTierResponse toResponse(Event.PriceTier tier) {
    return new PriceTierResponse(
        tier.getId().toHexString(),
        tier.getType(),
        tier.getPrice(),
        CURRENCY,
        tier.getStartsAt(),
        tier.getEndsAt(),
        tier.getQuantity());
  }

  /** Builds a new price tier; type-dependent invariants are enforced before it is persisted. */
  public Event.PriceTier toNewPriceTier(CreatePriceTierRequest request) {
    return Event.PriceTier.builder()
        .id(new ObjectId())
        .type(com.tickeasy.common.enums.PriceTierType.valueOf(request.getType()))
        .price(request.getPrice())
        .startsAt(request.getStartsAt())
        .endsAt(request.getEndsAt())
        .quantity(request.getQuantity())
        .build();
  }
}
