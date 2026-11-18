package com.tickeasy.booking.support;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.model.value.SessionSeatsSnapshot;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.service.impl.ReservationServiceImpl;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Read-model data of a session on sale, shared by the reservation tests. */
public final class ReservationFixtures {

  public static final ObjectMapper OBJECT_MAPPER = JsonMapper.builder().findAndAddModules().build();

  private ReservationFixtures() {}

  /** A Catalog ObjectId (24 hex characters) built from a small number, as seat ids are. */
  public static String objectId(long value) {
    return String.format("%024x", value);
  }

  /** A Catalog UUID built from a small number, as session and ticket type ids are. */
  public static String uuid(long value) {
    return new java.util.UUID(0x4000L, 0x8000000000000000L | value).toString();
  }

  /** Session on sale now, event APPROVED, sale window open for a day. */
  public static SessionBookingSnapshot onSaleSession(
      java.util.UUID eventId,
      String sessionId,
      Integer maxTicketsPerAccount,
      SessionBookingSnapshot.TicketType... ticketTypes) {
    Instant now = Instant.now();
    return new SessionBookingSnapshot(
        eventId,
        "test-event",
        "Sự kiện kiểm thử",
        "Test event",
        EventStatus.APPROVED,
        now.minus(Duration.ofHours(1)),
        now.plus(Duration.ofDays(1)),
        false,
        "VND",
        maxTicketsPerAccount,
        false,
        false,
        sessionId,
        1,
        now.plus(Duration.ofDays(2)),
        now.plus(Duration.ofDays(2)).plus(Duration.ofHours(3)),
        EventSessionStatus.SCHEDULED,
        null,
        new ArrayList<>(Arrays.asList(ticketTypes)));
  }

  public static SessionBookingSnapshot.TicketType ticketType(
      String id, SeatType seatType, int maxPerOrder) {
    Instant now = Instant.now();
    return new SessionBookingSnapshot.TicketType(
        id,
        "Hạng " + id,
        "Class " + id,
        seatType,
        100_000L,
        maxPerOrder,
        now.minus(Duration.ofHours(1)),
        now.plus(Duration.ofDays(1)),
        new ArrayList<>(),
        new ArrayList<>(),
        new ArrayList<>());
  }

  /** A seat without row and column, so the orphan seat rule does not apply to it. */
  public static SessionSeatsSnapshot.Seat looseSeat(String seatId, String ticketTypeId) {
    return new SessionSeatsSnapshot.Seat(seatId, "zone-a", ticketTypeId, null, null, seatId);
  }

  public static SessionSeatsSnapshot seats(String sessionId, SessionSeatsSnapshot.Seat... seats) {
    return new SessionSeatsSnapshot(sessionId, new ArrayList<>(List.of(seats)));
  }

  public static ReservationProperties defaultProperties() {
    return new ReservationProperties();
  }

  public static ReservationServiceImpl service(
      SessionBookingCache cache,
      SessionInventoryRedisRepository inventoryRepository,
      ReservationRedisRepository reservationRepository,
      OrderItemRepository orderItemRepository,
      ReservationProperties properties) {
    return new ReservationServiceImpl(
        cache,
        inventoryRepository,
        reservationRepository,
        orderItemRepository,
        properties,
        OBJECT_MAPPER);
  }
}
