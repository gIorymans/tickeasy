package com.tickeasy.notification.event.producer;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.notification.model.dto.event.BroadcastRequestedPayload;
import com.tickeasy.notification.model.dto.event.TicketEmailRequestedPayload;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/**
 * Writes Notification's own commands to the outbox in the caller's transaction, so each one commits
 * atomically with the database change that asks for it. Topic {@code notification-events}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class NotificationEventProducer {

  public static final String EVENT_TYPE_TICKET_EMAIL_REQUESTED = "TICKET_EMAIL_REQUESTED";
  public static final String EVENT_TYPE_BROADCAST_REQUESTED = "BROADCAST_REQUESTED";

  private static final String AGGREGATE_NOTIFICATION = "NOTIFICATION";
  private static final String AGGREGATE_BROADCAST = "BROADCAST";

  private final OutboxWriter outboxWriter;

  /** Asks the consumer to send the ticket email of one delivery record. */
  public UUID publishTicketEmailRequested(TicketEmailRequestedPayload payload) {
    return write(
        AGGREGATE_NOTIFICATION,
        payload.notificationId(),
        EVENT_TYPE_TICKET_EMAIL_REQUESTED,
        payload);
  }

  /** Asks the consumer to start sending a campaign that is already PROCESSING. */
  public UUID publishBroadcastRequested(BroadcastRequestedPayload payload) {
    return write(
        AGGREGATE_BROADCAST, payload.campaignId(), EVENT_TYPE_BROADCAST_REQUESTED, payload);
  }

  private UUID write(String aggregateType, UUID aggregateId, String eventType, Object payload) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.NOTIFICATION_TOPIC)
            .aggregateType(aggregateType)
            .aggregateId(aggregateId.toString())
            .eventType(eventType)
            .eventVersion(1)
            .payload(payload)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info("Queued {} {} for {}", eventType, eventId, aggregateId);
    return eventId;
  }
}
