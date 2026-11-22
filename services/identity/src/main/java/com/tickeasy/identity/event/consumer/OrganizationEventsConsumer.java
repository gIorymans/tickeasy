package com.tickeasy.identity.event.consumer;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.InboxService;
import com.tickeasy.identity.service.AdminOrganizationService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/**
 * Receives Catalog's confirmations of the organization suspension saga and records them on the
 * suspension, deduplicated per {@code event_id} by the inbox. Identity's own events on the same
 * topic are skipped.
 *
 * <p>Payload of both confirmations: {@code organizationId}, {@code suspensionId}, {@code
 * affectedEventCount}.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class OrganizationEventsConsumer {

  public static final String EVENT_TYPE_SALES_PAUSED = "ORGANIZATION_SALES_PAUSED";
  public static final String EVENT_TYPE_SALES_RESUMED = "ORGANIZATION_SALES_RESUMED";

  private static final String CONSUMER_NAME = "identity.organization-events";
  private static final int SUPPORTED_VERSION = 1;

  private final ObjectMapper objectMapper;
  private final InboxService inboxService;
  private final AdminOrganizationService organizationService;

  @KafkaListener(
      topics = KafkaTopics.ORGANIZATION_TOPIC,
      groupId = "${spring.kafka.consumer.group-id:identity-service}")
  public void onOrganizationEvent(String message) throws JsonProcessingException {
    EventEnvelope envelope = objectMapper.readValue(message, EventEnvelope.class);
    String eventType = envelope.eventType();
    boolean paused = EVENT_TYPE_SALES_PAUSED.equals(eventType);
    boolean resumed = EVENT_TYPE_SALES_RESUMED.equals(eventType);
    if (!paused && !resumed) {
      log.debug("Skipping organization event type: {}", eventType);
      return;
    }
    // Errors are thrown so the error handler retries, then parks the message in the DLT.
    if (envelope.eventVersion() != SUPPORTED_VERSION) {
      throw new IllegalArgumentException(
          "Unsupported " + eventType + " version " + envelope.eventVersion());
    }
    inboxService.processOnce(CONSUMER_NAME, envelope, event -> handleConfirmation(event, resumed));
  }

  private void handleConfirmation(EventEnvelope envelope, boolean resumed) {
    JsonNode payload = envelope.payload();
    if (payload == null || payload.isNull()) {
      throw new IllegalArgumentException(envelope.eventType() + " has no payload");
    }
    String suspensionId = payload.path("suspensionId").asText(null);
    if (suspensionId == null) {
      throw new IllegalArgumentException(envelope.eventType() + " has no suspensionId");
    }
    int affectedEventCount = payload.path("affectedEventCount").asInt(0);
    organizationService.confirmSalesStep(
        UUID.fromString(suspensionId), resumed, affectedEventCount);
  }
}
