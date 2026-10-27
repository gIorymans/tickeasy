package com.tickeasy.common.outbox;

import lombok.Builder;

/**
 * Domain event to be written to the outbox table.
 *
 * @param topic Kafka topic the relay publishes to
 * @param aggregateType business aggregate name, e.g. {@code ORDER}
 * @param aggregateId aggregate id, used as the Kafka key so events of one aggregate share a
 *     partition
 * @param eventType event name, e.g. {@code ORDER_CREATED}
 * @param eventVersion payload schema version, defaults to 1
 * @param payload business payload, serialized with the service ObjectMapper
 * @param correlationId id tying together every event of one business flow; falls back to the
 *     current trace id when null
 * @param causationId {@code event_id} of the event that caused this one, null if none
 */
@Builder
public record OutboxMessage(
    String topic,
    String aggregateType,
    String aggregateId,
    String eventType,
    Integer eventVersion,
    Object payload,
    String correlationId,
    String causationId) {

  public OutboxMessage {
    requireText(topic, "topic");
    requireText(aggregateType, "aggregateType");
    requireText(aggregateId, "aggregateId");
    requireText(eventType, "eventType");
    if (payload == null) {
      throw new IllegalArgumentException("payload must not be null");
    }
    if (eventVersion == null) {
      eventVersion = 1;
    } else if (eventVersion < 1) {
      throw new IllegalArgumentException("eventVersion must be at least 1");
    }
  }

  private static void requireText(String value, String name) {
    if (value == null || value.isBlank()) {
      throw new IllegalArgumentException(name + " must not be blank");
    }
  }
}
