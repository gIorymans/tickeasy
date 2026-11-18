package com.tickeasy.booking.model.value;

import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import java.time.Instant;
import java.util.List;

/**
 * Items of a reservation as they were when held, stored as JSON in the reservation hash so reading
 * a hold never touches PostgreSQL.
 */
public record ReservationSnapshot(
    Instant createdAt,
    String currency,
    int totalQuantity,
    List<ReservationResponse.Seat> seats,
    List<ReservationResponse.GaItem> gaItems) {}
