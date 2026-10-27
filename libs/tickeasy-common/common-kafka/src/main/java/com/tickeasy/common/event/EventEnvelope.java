package com.tickeasy.common.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.UUID;

/**
 * Standard envelope shared by every domain event on Kafka.
 *
 * <p>{@code eventId} is the unique message id; consumers deduplicate on it and it must stay the
 * same when a message is retried or replayed from a DLQ. {@code causationId} is null for events
 * that are not caused by another event.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record EventEnvelope(
    @JsonProperty("event_id") UUID eventId,
    @JsonProperty("event_type") String eventType,
    @JsonProperty("event_version") int eventVersion,
    @JsonProperty("occurred_at") Instant occurredAt,
    @JsonProperty("producer") String producer,
    @JsonProperty("correlation_id") String correlationId,
    @JsonProperty("causation_id") String causationId,
    @JsonProperty("payload") JsonNode payload) {

  public static final String FIELD_EVENT_ID = "event_id";
  public static final String FIELD_EVENT_TYPE = "event_type";
  public static final String FIELD_EVENT_VERSION = "event_version";
  public static final String FIELD_OCCURRED_AT = "occurred_at";
  public static final String FIELD_PRODUCER = "producer";
  public static final String FIELD_CORRELATION_ID = "correlation_id";
  public static final String FIELD_CAUSATION_ID = "causation_id";
  public static final String FIELD_PAYLOAD = "payload";

  /** Kafka record headers copied from the envelope so consumers can route without parsing. */
  public static final String HEADER_EVENT_ID = "event_id";

  public static final String HEADER_EVENT_TYPE = "event_type";
  public static final String HEADER_EVENT_VERSION = "event_version";
}
