package com.tickeasy.booking.event.producer;

import com.tickeasy.booking.event.consumer.EventLifecycleEventsConsumer;
import com.tickeasy.booking.model.dto.catalog.EventApprovedPayload;
import com.tickeasy.booking.model.dto.catalog.FakeEventApprovedResponse;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Stand-in for the Catalog producer of {@code EVENT_APPROVED}, only in the dev and local profiles,
 * so the Booking consumer can be exercised before Catalog publishes the real event. It goes through
 * the Booking outbox, so the message on Kafka has the standard envelope and headers; only {@code
 * producer} says booking-service instead of catalog-service.
 */
@Slf4j
@Component
@Profile({"dev", "local"})
@RequiredArgsConstructor
public class FakeEventApprovedProducer {

  private final OutboxWriter outboxWriter;

  @Transactional
  public FakeEventApprovedResponse publish(EventApprovedPayload payload) {
    OutboxMessage message =
        OutboxMessage.builder()
            .topic(KafkaTopics.EVENT_LIFECYCLE_TOPIC)
            .aggregateType("EVENT")
            .aggregateId(payload.catalogEventId())
            .eventType(EventLifecycleEventsConsumer.EVENT_TYPE_EVENT_APPROVED)
            .eventVersion(1)
            .payload(payload)
            .build();
    UUID eventId = outboxWriter.write(message);
    log.info("Queued fake EVENT_APPROVED {} for event {}", eventId, payload.catalogEventId());
    return new FakeEventApprovedResponse(
        eventId, payload.catalogEventId(), KafkaTopics.EVENT_LIFECYCLE_TOPIC);
  }
}
