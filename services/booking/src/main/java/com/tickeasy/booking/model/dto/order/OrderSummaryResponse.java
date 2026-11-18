package com.tickeasy.booking.model.dto.order;

import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.entity.Order;
import java.time.Instant;
import java.util.UUID;

/**
 * One row of "my orders".
 *
 * @param eventName null when the event is no longer in the Booking read model
 * @param venueName null when the event is not in the read model or Catalog sent no venue
 * @param venueAddress same as {@code venueName}
 * @param sessionNo null when the session is no longer in the Booking read model
 * @param ticketCount tickets of the order, cancelled ones included
 * @param serverTime server clock when the page was built, the same on every row
 */
public record OrderSummaryResponse(
    UUID orderId,
    Order.Status status,
    UUID eventId,
    LocalizedText eventName,
    LocalizedText venueName,
    LocalizedText venueAddress,
    UUID sessionId,
    Integer sessionNo,
    Instant sessionStartAt,
    int ticketCount,
    long payableAmount,
    String currency,
    Instant createdAt,
    Instant expiresAt,
    Instant paidAt,
    Instant serverTime) {}
