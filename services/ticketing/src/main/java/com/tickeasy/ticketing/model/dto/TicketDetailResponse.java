package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;

/**
 * One ticket of the signed-in buyer with its check-in window and recipient. The event display
 * fields come from Catalog now and are null when Catalog has no value.
 *
 * @param eventStatus event status, for example {@code APPROVED} or {@code PUBLISHED}
 */
public record TicketDetailResponse(
    String id,
    String orderId,
    String orderItemId,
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
    Instant checkedInAt,
    Recipient recipient,
    Instant serverTime) {

  /** Person the ticket was issued to, as entered at checkout. */
  public record Recipient(String name, String phone, String email) {}
}
