package com.tickeasy.catalog.outbox;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.KafkaTopics;
import java.io.UncheckedIOException;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.slf4j.MDC;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class MongoOutboxWriter {

  private static final String DEFAULT_PRODUCER = "catalog-service";
  private static final String DEFAULT_AGGREGATE_TYPE = "EVENT";
  private static final int DEFAULT_EVENT_VERSION = 1;

  private final CatalogOutboxRepository outboxRepository;
  private final ObjectMapper objectMapper;

  public void enqueue(UUID aggregateEventId, String eventType, Object payload) {
    enqueue(aggregateEventId, eventType, payload, null, null);
  }

  public void enqueue(
      UUID aggregateEventId,
      String eventType,
      Object payload,
      String correlationId,
      String causationId) {
    enqueue(
        DEFAULT_AGGREGATE_TYPE,
        aggregateEventId.toString(),
        KafkaTopics.EVENT_LIFECYCLE_TOPIC,
        eventType,
        payload,
        correlationId,
        causationId);
  }

  /** Enqueues an acknowledgement on the organization topic, keyed by organization id. */
  public void enqueueOrganizationEvent(
      UUID organizationId, String eventType, Object payload, String causationId) {
    enqueue(
        "ORGANIZATION",
        organizationId.toString(),
        KafkaTopics.ORGANIZATION_TOPIC,
        eventType,
        payload,
        null,
        causationId);
  }

  /**
   * Enqueues an organizer refund request event, keyed by request id so that consumers see the
   * events of one request in order.
   */
  public void enqueueRefundRequestEvent(UUID refundRequestId, String eventType, Object payload) {
    enqueue(
        "REFUND_REQUEST",
        refundRequestId.toString(),
        KafkaTopics.REFUND_REQUEST_TOPIC,
        eventType,
        payload,
        null,
        null);
  }

  private void enqueue(
      String aggregateType,
      String aggregateId,
      String topic,
      String eventType,
      Object payload,
      String correlationId,
      String causationId) {
    String payloadJson;
    try {
      payloadJson = objectMapper.writeValueAsString(payload);
    } catch (JsonProcessingException exception) {
      throw new UncheckedIOException("Failed to serialize outbox payload to JSON", exception);
    }

    String resolvedCorrelationId = correlationId;
    if (resolvedCorrelationId == null || resolvedCorrelationId.isBlank()) {
      resolvedCorrelationId = MDC.get("traceId");
    }
    if (resolvedCorrelationId == null || resolvedCorrelationId.isBlank()) {
      resolvedCorrelationId = UUID.randomUUID().toString();
    }

    Instant now = Instant.now();
    CatalogOutboxRecord record =
        CatalogOutboxRecord.builder()
            .eventId(UUID.randomUUID())
            .aggregateType(aggregateType)
            .aggregateId(aggregateId)
            .topic(topic)
            .eventType(eventType)
            .eventVersion(DEFAULT_EVENT_VERSION)
            .producer(DEFAULT_PRODUCER)
            .correlationId(resolvedCorrelationId)
            .causationId(causationId)
            .payload(payloadJson)
            .status(CatalogOutboxRecord.Status.PENDING)
            .attemptCount(0)
            .occurredAt(now)
            .nextAttemptAt(now)
            .build();

    outboxRepository.save(record);
    log.debug(
        "Enqueued outbox record eventId={} eventType={} aggregateId={}",
        record.getEventId(),
        eventType,
        aggregateId);
  }
}
