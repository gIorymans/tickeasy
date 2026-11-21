package com.tickeasy.ticketing.service.impl;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.model.dto.event.OrderPaidPayload;
import com.tickeasy.ticketing.model.dto.event.TicketsIssuedPayload;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.TicketIssuanceService;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Issues tickets from {@code ORDER_PAID} and announces them with {@code TICKETS_ISSUED}. */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketIssuanceServiceImpl implements TicketIssuanceService {

  public static final String EVENT_TYPE_TICKETS_ISSUED = "TICKETS_ISSUED";
  private static final String AGGREGATE_TYPE_TICKET = "TICKET";
  private static final String HMAC_ALGORITHM = "HmacSHA256";

  /** Length of tickets.ticket_class_name; Catalog allows longer ticket type names. */
  private static final int TICKET_CLASS_NAME_MAX_LENGTH = 100;

  private final TicketRepository ticketRepository;
  private final OutboxWriter outboxWriter;
  private final QrCredentialProperties qrProperties;
  private final Clock clock;

  @Override
  @Transactional
  public boolean issueTickets(
      OrderPaidPayload orderPaid, UUID orderPaidEventId, String correlationId) {
    UUID orderId = UUID.fromString(orderPaid.orderId());
    if (ticketRepository.existsByOrderId(orderId)) {
      log.info("Tickets of order {} already issued, skipping ORDER_PAID", orderId);
      return false;
    }

    UUID eventId = UUID.fromString(orderPaid.catalogEventId());
    UUID sessionId = UUID.fromString(orderPaid.sessionId());
    Instant issuedAt = clock.instant().truncatedTo(ChronoUnit.MICROS);
    OrderPaidPayload.Contact contact = orderPaid.contact();
    // Recipient name is optional; Booking sends "" when it is null.
    String customerName =
        contact.name() == null || contact.name().isBlank() ? null : contact.name();

    List<Ticket> tickets = new ArrayList<>();
    for (OrderPaidPayload.Item item : orderPaid.items()) {
      UUID ticketId = UUID.randomUUID();
      Ticket ticket =
          Ticket.builder()
              .id(ticketId)
              .orderId(orderId)
              .orderItemId(UUID.fromString(item.orderItemId()))
              .eventId(eventId)
              .sessionId(sessionId)
              .ticketClassName(truncate(item.ticketTypeName(), TICKET_CLASS_NAME_MAX_LENGTH))
              .seatLabel(item.seatLabel())
              .customerName(customerName)
              .customerPhone(contact.phone())
              .customerEmail(contact.email())
              .qrSecretHash(qrSecretHash(ticketId, sessionId))
              .status(Ticket.Status.VALID)
              .issuedAt(issuedAt)
              .build();
      tickets.add(ticket);
    }
    ticketRepository.saveAll(tickets);

    TicketsIssuedPayload payload = toTicketsIssued(orderPaid, tickets, issuedAt);
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.TICKET_TOPIC)
            .aggregateType(AGGREGATE_TYPE_TICKET)
            .aggregateId(orderId.toString())
            .eventType(EVENT_TYPE_TICKETS_ISSUED)
            .payload(payload)
            .correlationId(correlationId)
            .causationId(orderPaidEventId.toString())
            .build();
    outboxWriter.write(message);
    log.info("Issued {} tickets for order {}", tickets.size(), orderId);
    return true;
  }

  private TicketsIssuedPayload toTicketsIssued(
      OrderPaidPayload orderPaid, List<Ticket> tickets, Instant issuedAt) {
    OrderPaidPayload.Contact contact = orderPaid.contact();
    // tickets-issued schema requires name to be a string, so null becomes "".
    String recipientName = contact.name() == null ? "" : contact.name();
    TicketsIssuedPayload.Recipient recipient =
        new TicketsIssuedPayload.Recipient(recipientName, contact.email(), contact.phone());

    List<TicketsIssuedPayload.IssuedTicket> issued = new ArrayList<>();
    for (Ticket ticket : tickets) {
      issued.add(
          new TicketsIssuedPayload.IssuedTicket(
              ticket.getId().toString(),
              ticket.getOrderItemId().toString(),
              ticket.getTicketClassName(),
              ticket.getSeatLabel(),
              ticket.getStatus().name()));
    }
    return new TicketsIssuedPayload(
        orderPaid.orderId(),
        orderPaid.catalogEventId(),
        orderPaid.eventName(),
        orderPaid.sessionId(),
        orderPaid.sessionStartAt(),
        orderPaid.buyerAccountId(),
        recipient,
        issuedAt,
        issued);
  }

  /**
   * {@code HMAC-SHA256(secretKey, ticketId + sessionId)} in Base64 (ticket-reservation-flow.md
   * 1.4). The result is the QR key the buyer's device signs QR codes with; it must never be logged.
   */
  private String qrSecretHash(UUID ticketId, UUID sessionId) {
    String secretKey = qrProperties.getSecretKey();
    if (secretKey == null || secretKey.isBlank()) {
      throw new IllegalStateException("tickeasy.ticketing.qr.secret-key is not configured");
    }
    byte[] keyBytes = secretKey.getBytes(StandardCharsets.UTF_8);
    byte[] message = (ticketId.toString() + sessionId).getBytes(StandardCharsets.UTF_8);
    try {
      Mac mac = Mac.getInstance(HMAC_ALGORITHM);
      mac.init(new SecretKeySpec(keyBytes, HMAC_ALGORITHM));
      return Base64.getEncoder().encodeToString(mac.doFinal(message));
    } catch (NoSuchAlgorithmException | InvalidKeyException e) {
      throw new IllegalStateException("Cannot compute the QR secret", e);
    }
  }

  private static String truncate(String value, int maxLength) {
    if (value.length() <= maxLength) {
      return value;
    }
    return value.substring(0, maxLength);
  }
}
