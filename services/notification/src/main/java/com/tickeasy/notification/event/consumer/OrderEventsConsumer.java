package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.service.OrderNotificationHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Booking order events ({@code ORDER_PAID}, {@code ORDER_CANCELLED}) deduplicated per
 * {@code event_id} by the inbox. Other order events are skipped.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrderEventsConsumer {

  public static final String EVENT_TYPE_ORDER_PAID = "ORDER_PAID";
  public static final String EVENT_TYPE_ORDER_CANCELLED = "ORDER_CANCELLED";

  private static final String CONSUMER_NAME = "notification.order-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final OrderNotificationHandler handler;

  @KafkaListener(
      topics = KafkaTopics.ORDER_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onOrderEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    boolean paid = EVENT_TYPE_ORDER_PAID.equals(envelope.eventType());
    boolean cancelled = EVENT_TYPE_ORDER_CANCELLED.equals(envelope.eventType());
    if (!paid && !cancelled) {
      log.debug("Skipping unsupported order event type: {}", envelope.eventType());
      return;
    }
    // Contract errors are thrown so the error handler retries, then parks the message in the DLT.
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported " + envelope.eventType() + " version " + envelope.eventVersion());
    }
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(envelope.eventType() + " has no payload");
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, event -> apply(event, paid));
  }

  private void apply(EventEnvelope envelope, boolean paid) {
    JsonNode payload = envelope.payload();
    log.info("Processing {}, event_id: {}", envelope.eventType(), envelope.eventId());
    if (paid) {
      handler.onOrderPaid(payload);
    } else {
      handler.onOrderCancelled(payload);
    }
  }
}
