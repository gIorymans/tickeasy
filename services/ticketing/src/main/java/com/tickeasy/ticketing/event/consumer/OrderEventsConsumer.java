package com.tickeasy.ticketing.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.ticketing.model.dto.event.OrderPaidPayload;
import com.tickeasy.ticketing.service.TicketIssuanceService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Booking order events and issues the tickets of paid orders (ticket-reservation-flow.md
 * 1.4), deduplicated per {@code event_id} by the inbox. Other order events are handled in later
 * sprints and skipped here.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventsConsumer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";

  private static final String CONSUMER_NAME = "ticketing.order-events";
  private static final int SUPPORTED_ORDER_PAID_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final TicketIssuanceService ticketIssuanceService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:ticketing-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_ORDER_PAID.equals(envelope.eventType())) {
      log.debug("Skipping unsupported order event type: {}", envelope.eventType());
      return;
    }
    // Schema and version errors are thrown so the error handler retries, then parks the message
    // in the DLT with its event_id unchanged.
    if (envelope.eventVersion() != SUPPORTED_ORDER_PAID_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported ORDER_PAID version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderPaid);
  }

  private void handleOrderPaid(EventEnvelope envelope) {
    OrderPaidPayload payload = readPayload(envelope);
    log.info(
        "Processing ORDER_PAID of order {}, event_id: {}", payload.orderId(), envelope.eventId());
    ticketIssuanceService.issueTickets(payload, envelope.eventId(), envelope.correlationId());
  }

  private OrderPaidPayload readPayload(EventEnvelope envelope) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException("ORDER_PAID " + envelope.eventId() + " has no payload");
    }
    OrderPaidPayload payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), OrderPaidPayload.class);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          "ORDER_PAID " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<OrderPaidPayload>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<OrderPaidPayload> first = violations.iterator().next();
      throw new IllegalArgumentException(
          "ORDER_PAID "
              + envelope.eventId()
              + " payload is invalid at "
              + first.getPropertyPath()
              + " ("
              + violations.size()
              + " violations)");
    }
    return payload;
  }
}
