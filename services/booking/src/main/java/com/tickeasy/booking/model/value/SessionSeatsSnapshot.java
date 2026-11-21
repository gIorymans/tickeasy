package com.tickeasy.booking.model.value;

import java.util.List;

/**
 * Sellable seats of a session (seats whose zone a NUMBERED ticket type sells), cached in Redis.
 * Live states are never cached. The list must be an {@code ArrayList} for the Redis serializer.
 */
public record SessionSeatsSnapshot(String sessionId, List<Seat> seats) {

  public record Seat(
      String seatId,
      String zoneId,
      String ticketTypeId,
      String rowLabel,
      Integer colNumber,
      String label,
      Integer x,
      Integer y) {

    /** Seat without a canvas position. */
    public Seat(
        String seatId,
        String zoneId,
        String ticketTypeId,
        String rowLabel,
        Integer colNumber,
        String label) {
      this(seatId, zoneId, ticketTypeId, rowLabel, colNumber, label, null, null);
    }
  }
}
