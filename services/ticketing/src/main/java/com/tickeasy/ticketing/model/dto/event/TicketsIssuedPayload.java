package com.tickeasy.ticketing.model.dto.event;

import java.time.Instant;
import java.util.List;

/**
 * Payload of {@code TICKETS_ISSUED} v1, see
 * libs/tickeasy-contracts/event-contracts/schemas/ticket/tickets-issued.v1.schema.json. The QR
 * secret never leaves Ticketing. {@code recipient} is PII and must not be logged.
 */
public record TicketsIssuedPayload(
    String orderId,
    String catalogEventId,
    String eventName,
    String sessionId,
    Instant sessionStartAt,
    String buyerAccountId,
    Recipient recipient,
    Instant issuedAt,
    List<IssuedTicket> tickets) {

  /** Recipient copied from {@code ORDER_PAID.contact}. */
  public record Recipient(String name, String email, String phone) {

    /** Keeps the recipient out of logs. */
    @Override
    public String toString() {
      return "Recipient[redacted]";
    }
  }

  /** One issued ticket; status is always {@code VALID} at issuance. */
  public record IssuedTicket(
      String ticketId,
      String orderItemId,
      String ticketTypeName,
      String seatLabel,
      String status) {}
}
