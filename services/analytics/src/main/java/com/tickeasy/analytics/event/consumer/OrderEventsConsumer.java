package com.tickeasy.analytics.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import com.tickeasy.analytics.service.FinancialFactService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Booking order events and records their financial facts (organizer-settlement-flow.md 3),
 * deduplicated per {@code event_id} by the inbox. The inbox mark and the fact commit in one
 * transaction. Other order events are not ledger facts and are skipped.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventsConsumer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";

  private static final String CONSUMER_NAME = "analytics.order-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final FinancialFactService financialFactService;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:analytics-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean orderPaid = EVENT_TYPE_ORDER_PAID.equals(eventType);
    boolean orderCancelled = EVENT_TYPE_ORDER_CANCELLED.equals(eventType);
    if (!orderPaid && !orderCancelled) {
      log.debug("Skipping order event type without financial fact: {}", eventType);
      return;
    }
    // Schema and version errors are thrown so the error handler retries, then parks the message
    // in the DLT with its event_id unchanged.
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported "
              + eventType
              + " version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    if (orderPaid) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderPaid);
      return;
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleOrderCancelled);
  }

  private void handleOrderPaid(EventEnvelope envelope) {
    OrderPaidPayload payload = readPayload(envelope, OrderPaidPayload.class);
    log.info(
        "Processing ORDER_PAID of order {}, event_id: {}", payload.orderId(), envelope.eventId());
    financialFactService.recordOrderPaid(payload, envelope.eventId());
  }

  private void handleOrderCancelled(EventEnvelope envelope) {
    OrderCancelledPayload payload = readPayload(envelope, OrderCancelledPayload.class);
    log.info(
        "Processing ORDER_CANCELLED of order {}, event_id: {}",
        payload.orderId(),
        envelope.eventId());
    financialFactService.recordOrderCancelled(payload, envelope.eventId());
  }

  private <T> T readPayload(EventEnvelope envelope, Class<T> payloadType) {
    String eventType = envelope.eventType();
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(eventType + " " + envelope.eventId() + " has no payload");
    }
    T payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), payloadType);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          eventType + " " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<T>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<T> first = violations.iterator().next();
      throw new IllegalArgumentException(
          eventType
              + " "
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
