package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.EventOverviewResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.EventOverviewService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Catalog owns inventory and schedule only. Sales and check-in figures are zero until Booking,
 * Ticketing and Analytics expose them; replace those fields then, keeping the response shape.
 */
@Service
@RequiredArgsConstructor
public class EventOverviewServiceImpl implements EventOverviewService {
  private static final String CURRENCY = "VND";

  private final EventAccessLoader loader;
  private final EventSessionRepository sessions;
  private final LocalizedTextMapper texts;

  @Override
  public EventOverviewResponse get(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    List<Event.TicketClass> classes =
        event.getTicketClasses() == null ? List.of() : event.getTicketClasses();
    List<EventSession> eventSessions =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId());
    Instant now = Instant.now();
    LocalDate today = LocalDate.ofInstant(now, ZoneOffset.UTC);

    return new EventOverviewResponse(
        event.getId().toString(),
        salesOpenAt(event, classes),
        today,
        today,
        now,
        now,
        CURRENCY,
        classes.stream()
            .map(
                ticket ->
                    new EventOverviewResponse.TicketClass(
                        ticket.getId().toHexString(),
                        texts.toResponse(ticket.getName()),
                        ticket.getPrice()))
            .toList(),
        eventSessions.stream()
            .flatMap(
                session ->
                    classes.stream()
                        .map(
                            ticket ->
                                new EventOverviewResponse.Inventory(
                                    session.getId().toHexString(),
                                    ticket.getId().toHexString(),
                                    ticket.getTotalQuantity(),
                                    0,
                                    0L,
                                    0)))
            .toList(),
        List.of(),
        eventSessions.stream()
            .map(
                session ->
                    new EventOverviewResponse.Session(
                        session.getId().toHexString(),
                        session.getStartsAt(),
                        session.getStatus(),
                        session.getCheckinOpensAt(),
                        session.getCheckinClosesAt(),
                        0,
                        0,
                        session.getUpdatedAt()))
            .toList());
  }

  /**
   * The event-wide opening when set, otherwise the earliest ticket class; null if not configured.
   */
  private Instant salesOpenAt(Event event, List<Event.TicketClass> classes) {
    if (event.getSaleStartAt() != null) {
      return event.getSaleStartAt();
    }
    return classes.stream()
        .map(Event.TicketClass::getSaleStartAt)
        .filter(Objects::nonNull)
        .min(Comparator.naturalOrder())
        .orElse(null);
  }
}
