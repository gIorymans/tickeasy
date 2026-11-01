package com.tickeasy.common.outbox;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import org.slf4j.MDC;
import org.springframework.transaction.support.TransactionSynchronizationManager;

public class JdbcOutboxWriter implements OutboxWriter {

  // Key populated by Micrometer Tracing; used as correlation id when the caller has none.
  private static final String TRACE_ID_MDC_KEY = "traceId";

  private final JdbcOutboxRepository repository;
  private final ObjectMapper objectMapper;
  private final String producer;
  private final Clock clock;

  public JdbcOutboxWriter(
      JdbcOutboxRepository repository, ObjectMapper objectMapper, String producer, Clock clock) {
    this.repository = repository;
    this.objectMapper = objectMapper;
    this.producer = producer;
    this.clock = clock;
  }

  @Override
  public UUID write(OutboxMessage message) {
    if (!TransactionSynchronizationManager.isActualTransactionActive()) {
      throw new IllegalStateException(
          "OutboxWriter.write must run inside the transaction of the business change");
    }

    String payload;
    try {
      payload = objectMapper.writeValueAsString(message.payload());
    } catch (JsonProcessingException e) {
      throw new OutboxException("Failed to serialize payload of event " + message.eventType(), e);
    }

    UUID eventId = UUID.randomUUID();
    Instant now = clock.instant();
    String correlationId =
        message.correlationId() != null ? message.correlationId() : MDC.get(TRACE_ID_MDC_KEY);

    repository.insert(
        new OutboxRecord(
            eventId,
            message.aggregateType(),
            message.aggregateId(),
            message.topic(),
            message.eventType(),
            message.eventVersion(),
            payload,
            producer,
            correlationId,
            message.causationId(),
            now,
            0),
        now);
    return eventId;
  }
}
