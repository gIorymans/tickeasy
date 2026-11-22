package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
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
 * Consumes Payment events and tells the buyer about {@code PAYMENT_REFUNDED}. {@code
 * PAYMENT_SUCCEEDED} and {@code PAYMENT_FAILED} are covered by the order events that follow them.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PaymentEventsConsumer {

  public static final String EVENT_TYPE_PAYMENT_REFUNDED = "PAYMENT_REFUNDED";

  private static final String CONSUMER_NAME = "notification.payment-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final OrderNotificationHandler handler;

  @KafkaListener(
      topics = KafkaTopics.PAYMENT_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onPaymentEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_PAYMENT_REFUNDED.equals(envelope.eventType())) {
      log.debug("Skipping unsupported payment event type: {}", envelope.eventType());
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported PAYMENT_REFUNDED version " + envelope.eventVersion());
    }
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException("PAYMENT_REFUNDED has no payload");
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handle);
  }

  private void handle(EventEnvelope envelope) {
    log.info("Processing PAYMENT_REFUNDED, event_id: {}", envelope.eventId());
    handler.onPaymentRefunded(envelope.payload());
  }
}
