package com.tickeasy.booking.model.dto.reservation;

import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.common.enums.ReservationStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A reservation (temporary hold) of the signed-in buyer.
 *
 * @param status {@code HELD} until {@code expiresAt}, then {@code EXPIRED}; {@code RELEASED} once
 *     the buyer let it go
 * @param remainingSeconds seconds left of the hold, 0 once it is no longer {@code HELD}
 * @param serverTime clock of the server when the response was built, to align the countdown
 */
public record ReservationResponse(
    UUID reservationId,
    UUID eventId,
    String sessionId,
    ReservationStatus status,
    Instant createdAt,
    Instant expiresAt,
    long remainingSeconds,
    Instant serverTime,
    int totalQuantity,
    String currency,
    List<Seat> seats,
    List<GaItem> gaItems) {

  /**
   * @param listPrice list price of the seat's ticket type; early bird and discounts are priced at
   *     checkout
   */
  public record Seat(
      String seatId,
      String label,
      String rowLabel,
      Integer colNumber,
      String zoneId,
      String ticketTypeId,
      LocalizedText ticketTypeName,
      long listPrice) {}

  public record GaItem(
      String ticketTypeId, LocalizedText ticketTypeName, int quantity, long listPrice) {}
}
