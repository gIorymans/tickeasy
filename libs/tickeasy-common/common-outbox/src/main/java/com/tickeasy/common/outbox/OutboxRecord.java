package com.tickeasy.common.outbox;

import java.time.Instant;
import java.util.UUID;

/** Outbox row loaded by the relay. {@code payload} is the raw JSON text stored in the table. */
public record OutboxRecord(
    UUID id,
    String aggregateType,
    String aggregateId,
    String topic,
    String eventType,
    int eventVersion,
    String payload,
    String producer,
    String correlationId,
    String causationId,
    Instant occurredAt,
    int attemptCount) {}
