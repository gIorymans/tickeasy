package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;

/**
 * One ticket of "Vé của tôi"; class and seat are snapshots taken at issuance. Session times and the
 * event display fields come from Catalog now; the display fields are null when Catalog has no
 * value.
 *
 * @param eventStatus event status, for example {@code APPROVED} or {@code PUBLISHED}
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
    Instant issuedAt,
    Instant checkedInAt) {}
