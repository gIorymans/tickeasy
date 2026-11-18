package com.tickeasy.booking.model.dto.booking;

import com.tickeasy.common.enums.SeatStatus;

/**
 * One sellable seat of a session with its live state.
 *
 * @param x horizontal canvas position of the seat, null when Catalog has none stored
 * @param y vertical canvas position of the seat, null when Catalog has none stored
 */
public record SessionSeatResponse(
    String seatId,
    String zoneId,
    String ticketTypeId,
    String rowLabel,
    Integer colNumber,
    String label,
    Integer x,
    Integer y,
    SeatStatus status) {}
