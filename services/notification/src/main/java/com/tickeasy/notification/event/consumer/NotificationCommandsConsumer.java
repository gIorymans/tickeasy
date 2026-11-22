package com.tickeasy.notification.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.notification.event.producer.NotificationEventProducer;
import com.tickeasy.notification.model.dto.event.BroadcastRequestedPayload;
import com.tickeasy.notification.model.dto.event.TicketEmailRequestedPayload;
import com.tickeasy.notification.service.BroadcastSender;
import com.tickeasy.notification.service.OrderNotificationHandler;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Consumes Notification's own commands: {@code TICKET_EMAIL_REQUESTED} (resend a ticket email) and
 * {@code BROADCAST_REQUESTED} (send a campaign in batches).
 *
 * <p>The ticket email is deduplicated by the inbox. A broadcast runs long, so it is not wrapped in
 * one inbox transaction; {@code BroadcastSender} is idempotent per campaign and address instead.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class NotificationCommandsConsumer {

  private static final String CONSUMER_NAME = "notification.commands";

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final OrderNotificationHandler orderNotificationHandler;
  private final BroadcastSender broadcastSender;

  @KafkaListener(
      topics = KafkaTopics.NOTIFICATION_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:notification-service}")
  public void onCommand(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String type = envelope.eventType();
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(type + " has no payload");
    }
    if (NotificationEventProducer.EVENT_TYPE_TICKET_EMAIL_REQUESTED.equals(type)) {
      inboxService.processOnce(CONSUMER_NAME, envelope, this::handleTicketEmail);
    } else if (NotificationEventProducer.EVENT_TYPE_BROADCAST_REQUESTED.equals(type)) {
      handleBroadcast(envelope);
    } else {
      log.debug("Skipping unsupported notification command: {}", type);
    }
  }

  private void handleTicketEmail(EventEnvelope envelope) {
    TicketEmailRequestedPayload payload = read(envelope, TicketEmailRequestedPayload.class);
    log.info("Processing TICKET_EMAIL_REQUESTED, event_id: {}", envelope.eventId());
    orderNotificationHandler.onTicketEmailRequested(payload);
  }

  private void handleBroadcast(EventEnvelope envelope) {
    BroadcastRequestedPayload payload = read(envelope, BroadcastRequestedPayload.class);
    log.info("Processing BROADCAST_REQUESTED, event_id: {}", envelope.eventId());
    broadcastSender.send(payload.campaignId());
  }

  private <T> T read(EventEnvelope envelope, Class<T> type) {
    try {
      return objectMapper.treeToValue(envelope.payload(), type);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          envelope.eventType() + " " + envelope.eventId() + " payload is not readable", e);
    }
  }
}
