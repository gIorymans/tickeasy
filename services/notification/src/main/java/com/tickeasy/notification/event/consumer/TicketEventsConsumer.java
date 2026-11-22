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

/** Consumes Ticketing events and sends the e-ticket email of {@code TICKETS_ISSUED}. */
@Slf4j
@Component
@RequiredArgsConstructor
public class TicketEventsConsumer {

  public static final String EVENT_TYPE_TICKETS_ISSUED = "TICKETS_ISSUED";

  private static final String CONSUMER_NAME = "notification.ticket-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final OrderNotificationHandler handler;

  @KafkaListener(
      topics = KafkaTopics.TICKET_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onTicketEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_TICKETS_ISSUED.equals(envelope.eventType())) {
      log.debug("Skipping unsupported ticket event type: {}", envelope.eventType());
      return;
    }
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported TICKETS_ISSUED version " + envelope.eventVersion());
    }
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException("TICKETS_ISSUED has no payload");
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handle);
  }

  private void handle(EventEnvelope envelope) {
    log.info("Processing TICKETS_ISSUED, event_id: {}", envelope.eventId());
    handler.onTicketsIssued(envelope.payload());
  }
}
