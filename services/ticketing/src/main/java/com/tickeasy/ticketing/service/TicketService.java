package com.tickeasy.ticketing.service;

import com.tickeasy.ticketing.model.dto.ListMyTicketsRequest;
import com.tickeasy.ticketing.model.dto.QrCredentialResponse;
import com.tickeasy.ticketing.model.dto.TicketDetailResponse;
import com.tickeasy.ticketing.model.dto.TicketPageResponse;
import java.util.UUID;

/** Read operations of the tickets owned by the signed-in buyer. */
public interface TicketService {

  /**
   * Lists the tickets of the buyer in one tab: upcoming by nearest session first, past by latest
   * session first. The buyer's orders come from Booking and session times from Catalog.
   *
   * @throws com.tickeasy.ticketing.exception.TicketException {@code TICKET_BOOKING_UNAVAILABLE},
   *     {@code TICKET_CATALOG_UNAVAILABLE} or {@code TICKET_SESSION_NOT_FOUND}
   */
  TicketPageResponse listMyTickets(UUID buyerAccountId, ListMyTicketsRequest request);

  /**
   * Reads one ticket of the buyer.
   *
   * @throws com.tickeasy.ticketing.exception.TicketException {@code TICKET_NOT_FOUND}, {@code
   *     TICKET_ACCESS_DENIED}, {@code TICKET_BOOKING_UNAVAILABLE}, {@code
   *     TICKET_CATALOG_UNAVAILABLE} or {@code TICKET_SESSION_NOT_FOUND}
   */
  TicketDetailResponse getMyTicket(UUID buyerAccountId, UUID ticketId);

  /**
   * Decides the QR state of one ticket of the buyer and returns the QR key only while it is {@code
   * ACTIVE} (dynamic-qr-flow.md 1.1).
   *
   * @throws com.tickeasy.ticketing.exception.TicketException {@code TICKET_NOT_FOUND}, {@code
   *     TICKET_ACCESS_DENIED}, {@code TICKET_BOOKING_UNAVAILABLE}, {@code
   *     TICKET_CATALOG_UNAVAILABLE} or {@code TICKET_SESSION_NOT_FOUND}
   */
  QrCredentialResponse getQrCredential(UUID buyerAccountId, UUID ticketId);
}
