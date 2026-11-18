package com.tickeasy.booking.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.model.dto.catalog.EventApprovedPayload;
import com.tickeasy.booking.service.EventReadModelService;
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
 * Consumes Catalog event lifecycle events and keeps the Booking read model and Redis stock in sync,
 * deduplicated per {@code event_id} by the inbox.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EventLifecycleEventsConsumer {

  public static final String EVENT_TYPE_EVENT_APPROVED = "EVENT_APPROVED";

  private static final String CONSUMER_NAME = "booking.event-lifecycle-events";
  private static final int SUPPORTED_EVENT_APPROVED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final Validator validator;
  private final EventReadModelService eventReadModelService;

  @KafkaListener(
      topics = KafkaTopics.EVENT_LIFECYCLE_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:booking-service}")
  public void onEventLifecycleEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    if (!EVENT_TYPE_EVENT_APPROVED.equals(envelope.eventType())) {
      log.debug("Skipping unsupported event lifecycle event type: {}", envelope.eventType());
      return;
    }
    // Schema and version errors are thrown so the error handler retries, then parks the message
    // in the DLT with its event_id unchanged.
    if (envelope.eventVersion() != SUPPORTED_EVENT_APPROVED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported EVENT_APPROVED version "
              + envelope.eventVersion()
              + " for event "
              + envelope.eventId());
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, this::handleEventApproved);
  }

  private void handleEventApproved(EventEnvelope envelope) {
    EventApprovedPayload payload = readPayload(envelope);
    log.info(
        "Processing EVENT_APPROVED of event {}, event_id: {}",
        payload.catalogEventId(),
        envelope.eventId());
    eventReadModelService.applyEventApproved(payload);
  }

  private EventApprovedPayload readPayload(EventEnvelope envelope) {
    if (envelope.payload() == null || envelope.payload().isNull()) {
      throw new IllegalArgumentException(
          "EVENT_APPROVED " + envelope.eventId() + " has no payload");
    }
    EventApprovedPayload payload;
    try {
      payload = objectMapper.treeToValue(envelope.payload(), EventApprovedPayload.class);
    } catch (JsonProcessingException e) {
      throw new IllegalArgumentException(
          "EVENT_APPROVED " + envelope.eventId() + " payload is not readable", e);
    }
    Set<ConstraintViolation<EventApprovedPayload>> violations = validator.validate(payload);
    if (!violations.isEmpty()) {
      ConstraintViolation<EventApprovedPayload> first = violations.iterator().next();
      throw new IllegalArgumentException(
          "EVENT_APPROVED "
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
