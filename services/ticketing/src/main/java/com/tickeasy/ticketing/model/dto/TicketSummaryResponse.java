package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;

/**
 * One ticket of "Vé của tôi"; class and seat are snapshots taken at issuance. Session times and the
 * event display fields come from Catalog now; the display fields are null when Catalog has no
 * value.
 *
 * @param eventStatus event status, for example {@code APPROVED} or {@code PUBLISHED}
 * @param checkinClosesAt end of the session check-in window; a {@code VALID} ticket past it has an
 *     {@code EXPIRED} QR credential, so the list shows the same state as the detail
 */
public record TicketSummaryResponse(
    String id,
    String orderId,
    String eventId,
    LocalizedText eventName,
    String eventSlug,
    String eventStatus,
    LocalizedText venueName,
    LocalizedText venueAddress,
    GeoPoint venueLocation,
    LocalizedText cityName,
    String sessionId,
    String ticketClassName,
    String seatLabel,
    Ticket.Status status,
    Instant sessionStartsAt,
    Instant sessionEndsAt,
    String sessionStatus,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    Instant issuedAt,
    Instant checkedInAt) {}
