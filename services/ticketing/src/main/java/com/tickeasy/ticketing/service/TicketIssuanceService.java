package com.tickeasy.ticketing.service;

import com.tickeasy.ticketing.model.dto.event.OrderPaidPayload;
import java.util.UUID;

/** Issues the e-tickets of a paid order (ticket-reservation-flow.md 1.4). */
public interface TicketIssuanceService {

  /**
   * Stores one {@code VALID} ticket with its QR secret per order item and appends {@code
   * TICKETS_ISSUED} to the outbox, in the caller's transaction. Does nothing when the tickets of
   * the order already exist, so a re-sent {@code ORDER_PAID} never issues or announces twice.
   *
   * @param orderPaid validated payload of {@code ORDER_PAID}
   * @param orderPaidEventId {@code event_id} of {@code ORDER_PAID}, the causation of the new event
   * @param correlationId correlation id of the flow, may be null
   * @return true if tickets were issued, false if they already existed
   */
  boolean issueTickets(OrderPaidPayload orderPaid, UUID orderPaidEventId, String correlationId);
}
