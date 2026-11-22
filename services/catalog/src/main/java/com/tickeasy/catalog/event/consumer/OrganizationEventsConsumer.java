package com.tickeasy.catalog.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.service.OrganizationSuspensionService;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Receives Identity's organization suspension and reactivation events. Catalog's own
 * acknowledgements and other organization events on the same topic are skipped.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrganizationEventsConsumer {

  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final OrganizationSuspensionService suspensionService;

  @KafkaListener(
      topics = KafkaTopics.ORGANIZATION_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:catalog-service}")
  public void onOrganizationEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean handled =
        OrganizationSuspensionService.EVENT_TYPE_SUSPENDED.equals(eventType)
            || OrganizationSuspensionService.EVENT_TYPE_REACTIVATED.equals(eventType);
    if (!handled) {
      log.debug("Skipping organization event type: {}", eventType);
      return;
    }
    // Errors are thrown so the error handler retries, then parks the message in the DLT.
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported " + eventType + " version " + envelope.eventVersion());
    }
    try {
      suspensionService.apply(envelope);
    } catch (DuplicateKeyException duplicate) {
      log.info("Organization event {} already processed, skipping", envelope.eventId());
    }
  }
}
