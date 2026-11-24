package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Rules that relate a ticket type to its own fields, to the event's sale window and to the seat-map
 * template the event has selected. Single-field rules live on the request DTOs.
 */
@Component
@RequiredArgsConstructor
public class TicketTypeRules {
  private final SeatMapRepository seatMaps;

  /**
   * Sales open and close for the whole event: a ticket type has no window of its own and always
   * carries the event's, which stays null on a draft until the sales policy sets it.
   */
  public static void inheritSaleWindow(Event.TicketClass ticket, Event event) {
    ticket.setSaleStartAt(event.getSaleStartAt());
    ticket.setSaleEndAt(event.getSaleEndAt());
  }

  /**
   * The only purchase limit is the event's per-account limit (ticket-reservation-flow 2.3), so a
   * ticket type has no per-order cap of its own. The stored cap is what one order can reach at
   * most: the account limit when the organizer set one, never more than the type's quantity. Group
   * discounts are checked against it.
   */
  public static void derivePerOrderCap(Event.TicketClass ticket, Integer accountLimit) {
    Integer quantity = ticket.getTotalQuantity();
    ticket.setMaxPerOrder(
        accountLimit == null || quantity == null ? quantity : Math.min(quantity, accountLimit));
  }

  /** The organizer's per-account limit of the event, or null for the platform default. */
  public static Integer accountLimit(Event event) {
    return event.getSalesPolicy() == null ? null : event.getSalesPolicy().getMaxTicketsPerAccount();
  }

  /**
   * The loaded ticket types, set to the given sale window, for a change of the event window. The
   * classes belong to an event read for this request, so they are updated in place.
   *
   * @throws EventException {@code CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW} if a time-based
   *     price tier would fall outside the new window
   */
  public static List<Event.TicketClass> withSaleWindow(
      List<Event.TicketClass> classes, Instant saleStartAt, Instant saleEndAt) {
    if (classes == null) {
      return null;
    }
    List<Event.TicketClass> updated = new ArrayList<>(classes.size());
    for (Event.TicketClass ticket : classes) {
      ticket.setSaleStartAt(saleStartAt);
      ticket.setSaleEndAt(saleEndAt);
      requireTiersInsideWindow(ticket);
      updated.add(ticket);
    }
    return updated;
  }

  /**
   * Requires every time-based price tier to sit inside the ticket type's (the event's) window; a
   * draft without a window yet is not checked.
   */
  public static void requireTiersInsideWindow(Event.TicketClass ticket) {
    if (ticket.getSaleStartAt() == null
        || ticket.getSaleEndAt() == null
        || ticket.getPriceTiers() == null) {
      return;
    }
    for (Event.PriceTier tier : ticket.getPriceTiers()) {
      boolean outside =
          tier.getStartsAt() != null
              && tier.getEndsAt() != null
              && (tier.getStartsAt().isBefore(ticket.getSaleStartAt())
                  || tier.getEndsAt().isAfter(ticket.getSaleEndAt()));
      if (outside) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW);
      }
    }
  }

  /**
   * Validates a complete ticket type against its event.
   *
   * @throws EventException with the code of the first rule the ticket type breaks
   */
  public void validate(Event.TicketClass ticket, Event event) {
    List<String> zones = ticket.getZones();
    if (new HashSet<>(zones).size() != zones.size()) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_ZONES_DUPLICATED);
    }
    boolean hasCustomZones = event.getCustomZones() != null && !event.getCustomZones().isEmpty();
    if (event.getSeatMapTemplateId() != null || hasCustomZones) {
      validateAgainstZones(ticket, event);
    }
  }

  /** The event's own zones take precedence over a template zone with the same ID. */
  private void validateAgainstZones(Event.TicketClass ticket, Event event) {
    List<SeatMap.Zone> templateZones =
        event.getSeatMapTemplateId() == null
            ? List.of()
            : seatMaps
                .findById(event.getSeatMapTemplateId())
                .filter(found -> found.getZones() != null)
                .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND))
                .getZones();
    List<Event.CustomZone> customZones =
        event.getCustomZones() == null ? List.of() : event.getCustomZones();
    SeatMap.Zone.Type expectedType =
        ticket.getSeatType() == SeatType.GA ? SeatMap.Zone.Type.GA : SeatMap.Zone.Type.SEATED;
    long capacity = 0;
    for (String zoneId : ticket.getZones()) {
      Event.CustomZone custom =
          customZones.stream().filter(item -> zoneId.equals(item.getId())).findFirst().orElse(null);
      if (custom != null) {
        if (expectedType != SeatMap.Zone.Type.GA) {
          throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_ZONE_TYPE_MISMATCH);
        }
        capacity += custom.getCapacity();
        continue;
      }
      SeatMap.Zone zone =
          templateZones.stream()
              .filter(item -> zoneId.equals(item.getId()))
              .findFirst()
              .orElseThrow(() -> new EventException(ErrorCode.CATALOG_TICKET_TYPE_ZONE_NOT_FOUND));
      if (zone.getType() != expectedType) {
        throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_ZONE_TYPE_MISMATCH);
      }
      capacity += zone.getCapacity() == null ? 0 : zone.getCapacity();
    }
    if (ticket.getSeatType() == SeatType.GA && ticket.getTotalQuantity() > capacity) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_QUANTITY_EXCEEDS_CAPACITY);
    }
  }
}
