package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.booking.BookingContextResponse;
import com.tickeasy.booking.model.dto.booking.SessionSeatResponse;
import java.util.List;
import java.util.UUID;

/**
 * Booking step 1 of a session: what can be bought and what is still free (FR22, FR23). Reads the
 * Catalog read model through the Redis cache and stock straight from Redis, never Catalog.
 */
public interface SessionBookingService {

  /**
   * Event, session, ticket types with GA stock, and the account limit of the caller.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_SESSION_NOT_FOUND}
   */
  BookingContextResponse getBookingContext(UUID accountId, String sessionId);

  /**
   * Sellable seats of the session with their live state, optionally of one zone only.
   *
   * @param zoneId zone to keep, or null for every zone
   * @throws com.tickeasy.common.exception.BusinessException {@code BOOKING_SESSION_NOT_FOUND}
   */
  List<SessionSeatResponse> listSeats(String sessionId, String zoneId);
}
