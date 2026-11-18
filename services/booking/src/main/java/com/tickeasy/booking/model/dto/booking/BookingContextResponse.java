package com.tickeasy.booking.model.dto.booking;

import com.tickeasy.booking.model.value.GroupDiscountSnapshot;
import com.tickeasy.booking.model.value.PriceTierSnapshot;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Booking step 1 of a session for the signed-in buyer.
 *
 * @param serverTime clock of the server, to align countdowns and sale windows
 * @param onSale whether a hold can be placed right now
 * @param unavailableCode error code a hold would get while {@code onSale} is false, else null
 */
public record BookingContextResponse(
    Instant serverTime,
    boolean onSale,
    String unavailableCode,
    Event event,
    Session session,
    List<TicketType> ticketTypes,
    Account account) {

  /**
   * @param venueName null when Catalog sent no venue
   */
  public record Event(
      UUID id,
      String slug,
      LocalizedText name,
      LocalizedText venueName,
      EventStatus status,
      Instant saleStartAt,
      Instant saleEndAt,
      boolean salesPaused,
      String currency,
      boolean waitingRoomEnabled,
      boolean recipientIdentityRequired) {}

  /**
   * @param seatMap zones of the session seat map, null when Catalog sent no zones
   */
  public record Session(
      String id,
      int sessionNo,
      Instant startsAt,
      Instant endsAt,
      EventSessionStatus status,
      String seatMapId,
      SeatMap seatMap) {}

  /** Minimal seat map: only the zones Catalog sends; no canvas size, stage or zone shape. */
  public record SeatMap(List<Zone> zones) {}

  /**
   * @param color zone color from the seat map, null when Catalog has none
   * @param type {@code SEATED} or {@code GA}
   * @param capacity zone capacity, null for a SEATED zone
   * @param availableCount SEATED: seats AVAILABLE now (not sold, not held); GA: tickets left of the
   *     GA ticket types selling the zone; null when no ticket type sells the zone
   */
  public record Zone(
      String id, String name, String color, String type, Integer capacity, Long availableCount) {}

  /**
   * @param price list price in the event currency, before early bird tiers and group discounts
   * @param onSale whether now is inside the ticket type's own sale window
   * @param availableQuantity GA tickets left in this session; null for NUMBERED ticket types, whose
   *     availability is read seat by seat
   */
  public record TicketType(
      String id,
      LocalizedText name,
      SeatType seatType,
      long price,
      int maxPerOrder,
      Instant saleStartAt,
      Instant saleEndAt,
      boolean onSale,
      List<String> zoneIds,
      Long availableQuantity,
      List<PriceTierSnapshot> priceTiers,
      List<GroupDiscountSnapshot> groupDiscounts) {}

  /**
   * Account limit of the event (ticket-reservation-flow.md 2.3).
   *
   * @param purchasedTicketCount tickets in PAID and PENDING_PAYMENT orders of the event
   * @param heldTicketCount tickets of the active reservation, 0 without one
   * @param remainingTicketCount tickets the account can still hold, never negative
   */
  public record Account(
      int maxTicketsPerAccount,
      long purchasedTicketCount,
      long heldTicketCount,
      long remainingTicketCount,
      ActiveReservation activeReservation) {}

  /** The hold the account already has in this event, possibly in another session. */
  public record ActiveReservation(UUID reservationId, String sessionId, Instant expiresAt) {}
}
