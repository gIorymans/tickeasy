package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.Ticket;
import java.time.Instant;

/**
 * Scanner App ticket projection containing {@code qrSecretHash} for offline verification and
 * masked/hashed buyer PII. {@code toString} redacts {@code qrSecretHash} so it is never logged.
 */
public record CheckinTicketResponse(
    String id,
    String eventId,
    String sessionId,
    String ticketClassName,
    String seatLabel,
    Ticket.Status status,
    String qrSecretHash,
    Instant checkedInAt,
    String customerNameMasked,
    String customerPhoneMasked,
    String customerPhoneHash) {

  @Override
  public String toString() {
    return "CheckinTicketResponse[id="
        + id
        + ", eventId="
        + eventId
        + ", sessionId="
        + sessionId
        + ", status="
        + status
        + ", qrSecretHash=redacted]";
  }
}
