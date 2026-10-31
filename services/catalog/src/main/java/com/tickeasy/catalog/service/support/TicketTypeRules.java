package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.ErrorCode;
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
   * Validates a complete ticket type against its event.
   *
   * @throws EventException with the code of the first rule the ticket type breaks
   */
  public void validate(Event.TicketClass ticket, Event event) {
    List<String> zones = ticket.getZones();
    if (new HashSet<>(zones).size() != zones.size()) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_ZONES_DUPLICATED);
    }
    if (ticket.getMaxPerOrder() > ticket.getTotalQuantity()) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_MAX_PER_ORDER_EXCEEDS_QUANTITY);
    }
    if (!ticket.getSaleEndAt().isAfter(ticket.getSaleStartAt())) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_SALE_WINDOW_INVALID);
    }
    boolean startsBeforeEvent =
        event.getSaleStartAt() != null && ticket.getSaleStartAt().isBefore(event.getSaleStartAt());
    boolean endsAfterEvent =
        event.getSaleEndAt() != null && ticket.getSaleEndAt().isAfter(event.getSaleEndAt());
    if (startsBeforeEvent || endsAfterEvent) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_SALE_OUTSIDE_EVENT_WINDOW);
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
