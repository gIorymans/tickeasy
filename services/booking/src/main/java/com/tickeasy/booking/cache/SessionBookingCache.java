package com.tickeasy.booking.cache;

import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.grpc.CatalogSalesLimitAdapter;
import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.CatalogEventSession;
import com.tickeasy.booking.model.entity.CatalogSessionSeat;
import com.tickeasy.booking.model.entity.CatalogTicketType;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.model.value.SessionSeatsSnapshot;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.CatalogEventSessionRepository;
import com.tickeasy.booking.repository.CatalogSessionSeatRepository;
import com.tickeasy.booking.repository.CatalogTicketTypeRepository;
import com.tickeasy.common.redis.service.RedisService;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Read-through Redis cache of the Catalog read model used by booking step 1, which takes the
 * highest load of the platform (NFR01, NFR02). Only data that changes on a new approval is cached;
 * stock and seat states are always read live. Redis failures fall back to PostgreSQL so a cache
 * outage never fails a request.
 *
 * <p>Keys carry a schema version; raise it when a snapshot record changes incompatibly.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SessionBookingCache {

  private static final String CONTEXT_PREFIX = "booking:context:v2:";
  private static final String SEATS_PREFIX = "booking:seats:v2:";

  private final RedisService redisService;
  private final ReservationProperties properties;
  private final CatalogEventSessionRepository sessionRepository;
  private final CatalogEventRepository eventRepository;
  private final CatalogTicketTypeRepository ticketTypeRepository;
  private final CatalogSessionSeatRepository seatRepository;
  private final CatalogSalesLimitAdapter salesLimits;

  /**
   * Event, session and ticket types of a session.
   *
   * @return empty when the session or its event is not in the read model
   */
  public Optional<SessionBookingSnapshot> findSession(String sessionId) {
    String key = CONTEXT_PREFIX + sessionId;
    Object cached = read(key);
    if (cached instanceof SessionBookingSnapshot snapshot) {
      return Optional.of(snapshot);
    }
    Optional<SessionBookingSnapshot> loaded = loadSession(sessionId);
    loaded.ifPresent(snapshot -> store(key, snapshot, properties.getContextCacheTtl()));
    return loaded;
  }

  /** Sellable seats of a session; empty for a session without numbered seats. */
  public SessionSeatsSnapshot getSeats(String sessionId) {
    String key = SEATS_PREFIX + sessionId;
    Object cached = read(key);
    if (cached instanceof SessionSeatsSnapshot snapshot) {
      return snapshot;
    }
    SessionSeatsSnapshot loaded = loadSeats(sessionId);
    store(key, loaded, properties.getSeatCacheTtl());
    return loaded;
  }

  private Optional<SessionBookingSnapshot> loadSession(String sessionId) {
    CatalogEventSession session =
        sessionRepository.findById(UUID.fromString(sessionId)).orElse(null);
    if (session == null) {
      return Optional.empty();
    }
    CatalogEvent event = eventRepository.findById(session.getEventId()).orElse(null);
    if (event == null) {
      return Optional.empty();
    }
    // The one purchase limit is the account limit of the event (ticket-reservation-flow 2.3): every
    // ticket type takes it as its per-order cap, so an older per-type cap cannot be lower. One hold
    // also stays within the per-hold limit the administrator configures.
    int accountLimit =
        event.getMaxTicketsPerAccount() != null
            ? event.getMaxTicketsPerAccount()
            : properties.getDefaultMaxTicketsPerAccount();
    int perHoldCap = Math.min(accountLimit, salesLimits.maxTicketsPerHold());
    List<SessionBookingSnapshot.TicketType> ticketTypes = new ArrayList<>();
    for (CatalogTicketType ticketType : ticketTypeRepository.findByEventId(event.getId())) {
      // Sales open and close for the whole event at once: every ticket type takes the event's
      // sale window, so an older per-type window stored before that rule cannot drift from it.
      ticketTypes.add(
          new SessionBookingSnapshot.TicketType(
              ticketType.getId().toString(),
              ticketType.getNameVi(),
              ticketType.getNameEn(),
              ticketType.getSeatType(),
              ticketType.getPrice(),
              perHoldCap,
              event.getSaleStartAt(),
              event.getSaleEndAt(),
              new ArrayList<>(ticketType.getZoneIds()),
              new ArrayList<>(ticketType.getPriceTiers()),
              new ArrayList<>(ticketType.getGroupDiscounts())));
    }
    SessionBookingSnapshot snapshot =
        new SessionBookingSnapshot(
            event.getId(),
            event.getSlug(),
            event.getNameVi(),
            event.getNameEn(),
            event.getStatus(),
            event.getSaleStartAt(),
            event.getSaleEndAt(),
            event.isSalesPaused(),
            event.getCurrency(),
            event.getMaxTicketsPerAccount(),
            event.isWaitingRoomEnabled(),
            event.isRecipientIdentityRequired(),
            session.getId().toString(),
            session.getSessionNo(),
            session.getStartsAt(),
            session.getEndsAt(),
            session.getStatus(),
            session.getSeatMapId(),
            ticketTypes,
            event.getVenueNameVi(),
            event.getVenueNameEn(),
            new ArrayList<>(session.getZones()));
    return Optional.of(snapshot);
  }

  private SessionSeatsSnapshot loadSeats(String sessionId) {
    List<SessionSeatsSnapshot.Seat> seats = new ArrayList<>();
    for (CatalogSessionSeat seat : seatRepository.findBySessionId(UUID.fromString(sessionId))) {
      // A seat no ticket type sells is never offered (V004 catalog_session_seats).
      if (seat.getTicketTypeId() == null) {
        continue;
      }
      seats.add(
          new SessionSeatsSnapshot.Seat(
              seat.getSeatId(),
              seat.getZoneId(),
              seat.getTicketTypeId().toString(),
              seat.getRowLabel(),
              seat.getColNumber(),
              seat.getLabel(),
              seat.getX(),
              seat.getY()));
    }
    return new SessionSeatsSnapshot(sessionId, seats);
  }

  private Object read(String key) {
    try {
      return redisService.get(key);
    } catch (RuntimeException exception) {
      log.warn("Booking cache read of {} failed; reading PostgreSQL", key, exception);
      return null;
    }
  }

  private void store(String key, Object value, Duration ttl) {
    try {
      redisService.set(key, value, ttl);
    } catch (RuntimeException exception) {
      log.warn("Booking cache write of {} failed", key, exception);
    }
  }
}
