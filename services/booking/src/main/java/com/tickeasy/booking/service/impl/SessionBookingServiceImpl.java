package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.model.dto.booking.BookingContextResponse;
import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.booking.SessionSeatResponse;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.model.value.SessionSeatsSnapshot;
import com.tickeasy.booking.model.value.ZoneSnapshot;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.service.SessionBookingService;
import com.tickeasy.booking.service.support.SaleRules;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatStatus;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class SessionBookingServiceImpl implements SessionBookingService {

  private final SessionBookingCache sessionCache;
  private final SessionInventoryRedisRepository inventoryRepository;
  private final ReservationRedisRepository reservationRepository;
  private final OrderItemRepository orderItemRepository;
  private final ReservationProperties properties;

  @Override
  public BookingContextResponse getBookingContext(UUID accountId, String sessionId) {
    SessionBookingSnapshot session = requireSession(sessionId);
    Instant now = Instant.now();
    ErrorCode blocker = SaleRules.saleBlocker(session, now);

    List<String> gaTicketTypeIds = new ArrayList<>();
    for (SessionBookingSnapshot.TicketType ticketType : session.ticketTypes()) {
      if (ticketType.seatType() == SeatType.GA) {
        gaTicketTypeIds.add(ticketType.id());
      }
    }
    List<Long> gaStock = inventoryRepository.findGaInventory(session.sessionId(), gaTicketTypeIds);

    List<BookingContextResponse.TicketType> ticketTypes = new ArrayList<>();
    for (SessionBookingSnapshot.TicketType ticketType : session.ticketTypes()) {
      Long available = null;
      int gaIndex = gaTicketTypeIds.indexOf(ticketType.id());
      if (gaIndex >= 0) {
        Long stock = gaStock.get(gaIndex);
        available = stock == null ? 0L : Math.max(0L, stock);
      }
      ticketTypes.add(
          new BookingContextResponse.TicketType(
              ticketType.id(),
              new LocalizedText(ticketType.nameVi(), ticketType.nameEn()),
              ticketType.seatType(),
              ticketType.price(),
              ticketType.maxPerOrder(),
              ticketType.saleStartAt(),
              ticketType.saleEndAt(),
              SaleRules.ticketTypeOnSale(ticketType, now),
              ticketType.zoneIds(),
              available,
              ticketType.priceTiers(),
              ticketType.groupDiscounts()));
    }

    BookingContextResponse.Event event =
        new BookingContextResponse.Event(
            session.eventId(),
            session.slug(),
            new LocalizedText(session.nameVi(), session.nameEn()),
            venueName(session),
            session.eventStatus(),
            session.saleStartAt(),
            session.saleEndAt(),
            session.salesPaused(),
            session.currency(),
            session.waitingRoomEnabled(),
            session.recipientIdentityRequired());
    BookingContextResponse.Session sessionView =
        new BookingContextResponse.Session(
            session.sessionId(),
            session.sessionNo(),
            session.startsAt(),
            session.endsAt(),
            session.sessionStatus(),
            session.seatMapId(),
            seatMap(session, ticketTypes));
    String unavailableCode = blocker == null ? null : blocker.getCode();
    return new BookingContextResponse(
        now,
        blocker == null,
        unavailableCode,
        event,
        sessionView,
        ticketTypes,
        accountView(accountId, session, now));
  }

  @Override
  public List<SessionSeatResponse> listSeats(String sessionId, String zoneId) {
    SessionBookingSnapshot session = requireSession(sessionId);
    List<SessionSeatsSnapshot.Seat> seats = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : sessionCache.getSeats(session.sessionId()).seats()) {
      if (zoneId == null || zoneId.equals(seat.zoneId())) {
        seats.add(seat);
      }
    }
    List<String> seatIds = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : seats) {
      seatIds.add(seat.seatId());
    }
    List<String> states = inventoryRepository.findSeatStates(session.sessionId(), seatIds);
    List<String> locks = inventoryRepository.findSeatLocks(session.sessionId(), seatIds);

    List<SessionSeatResponse> result = new ArrayList<>();
    for (int i = 0; i < seats.size(); i++) {
      SessionSeatsSnapshot.Seat seat = seats.get(i);
      result.add(
          new SessionSeatResponse(
              seat.seatId(),
              seat.zoneId(),
              seat.ticketTypeId(),
              seat.rowLabel(),
              seat.colNumber(),
              seat.label(),
              seat.x(),
              seat.y(),
              SessionInventoryRedisRepository.seatStatus(states.get(i), locks.get(i))));
    }
    return result;
  }

  private static LocalizedText venueName(SessionBookingSnapshot session) {
    if (session.venueNameVi() == null) {
      return null;
    }
    return new LocalizedText(session.venueNameVi(), session.venueNameEn());
  }

  /**
   * Zones of the seat map with their live availability; null when the session has no zones.
   * Availability of SEATED zones needs the live state of every sellable seat, as the seat list
   * does.
   */
  private BookingContextResponse.SeatMap seatMap(
      SessionBookingSnapshot session, List<BookingContextResponse.TicketType> ticketTypes) {
    if (session.zones() == null || session.zones().isEmpty()) {
      return null;
    }
    Map<String, Long> availableSeatsByZone = availableSeatsByZone(session);
    List<BookingContextResponse.Zone> zones = new ArrayList<>();
    for (ZoneSnapshot zone : session.zones()) {
      Long availableCount;
      if ("GA".equals(zone.type())) {
        availableCount = gaAvailable(zone.id(), ticketTypes);
      } else {
        availableCount = availableSeatsByZone.getOrDefault(zone.id(), 0L);
      }
      zones.add(
          new BookingContextResponse.Zone(
              zone.id(), zone.name(), zone.color(), zone.type(), zone.capacity(), availableCount));
    }
    return new BookingContextResponse.SeatMap(zones);
  }

  private Map<String, Long> availableSeatsByZone(SessionBookingSnapshot session) {
    List<SessionSeatsSnapshot.Seat> seats = sessionCache.getSeats(session.sessionId()).seats();
    List<String> seatIds = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : seats) {
      seatIds.add(seat.seatId());
    }
    List<String> states = inventoryRepository.findSeatStates(session.sessionId(), seatIds);
    List<String> locks = inventoryRepository.findSeatLocks(session.sessionId(), seatIds);
    Map<String, Long> result = new HashMap<>();
    for (int i = 0; i < seats.size(); i++) {
      SeatStatus status = SessionInventoryRedisRepository.seatStatus(states.get(i), locks.get(i));
      if (status == SeatStatus.AVAILABLE) {
        result.merge(seats.get(i).zoneId(), 1L, Long::sum);
      }
    }
    return result;
  }

  /** Tickets left of the GA ticket types selling the zone; null when none sells it. */
  private static Long gaAvailable(
      String zoneId, List<BookingContextResponse.TicketType> ticketTypes) {
    Long total = null;
    for (BookingContextResponse.TicketType ticketType : ticketTypes) {
      boolean sellsZone =
          ticketType.seatType() == SeatType.GA && ticketType.zoneIds().contains(zoneId);
      if (sellsZone && ticketType.availableQuantity() != null) {
        total = (total == null ? 0L : total) + ticketType.availableQuantity();
      }
    }
    return total;
  }

  /**
   * Counts PAID and PENDING_PAYMENT tickets from PostgreSQL and HELD tickets from the active
   * reservation in Redis (ticket-reservation-flow.md 2.3).
   */
  private BookingContextResponse.Account accountView(
      UUID accountId, SessionBookingSnapshot session, Instant now) {
    int limit = SaleRules.accountLimit(session, properties.getDefaultMaxTicketsPerAccount());
    long purchased =
        orderItemRepository.sumTicketQuantity(
            accountId,
            session.eventId(),
            SaleRules.LIMITED_ORDER_STATUSES,
            OrderItem.Status.CANCELLED);

    BookingContextResponse.ActiveReservation active = null;
    long held = 0;
    Optional<UUID> activeId =
        reservationRepository.findActiveReservationId(session.eventId(), accountId);
    Optional<ReservationRedisRepository.StoredReservation> stored = Optional.empty();
    if (activeId.isPresent()) {
      stored = reservationRepository.find(activeId.get());
    }
    if (stored.isPresent() && isHeld(stored.get(), now)) {
      ReservationRedisRepository.StoredReservation reservation = stored.get();
      active =
          new BookingContextResponse.ActiveReservation(
              reservation.id(), reservation.sessionId(), reservation.expiresAt());
      held = reservation.quantity();
    }
    long remaining = Math.max(0L, limit - purchased - held);
    return new BookingContextResponse.Account(limit, purchased, held, remaining, active);
  }

  private static boolean isHeld(
      ReservationRedisRepository.StoredReservation reservation, Instant now) {
    return reservation.status() == ReservationStatus.HELD && now.isBefore(reservation.expiresAt());
  }

  private SessionBookingSnapshot requireSession(String sessionId) {
    String normalized = sessionId.toLowerCase(Locale.ROOT);
    return sessionCache
        .findSession(normalized)
        .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_SESSION_NOT_FOUND));
  }
}
