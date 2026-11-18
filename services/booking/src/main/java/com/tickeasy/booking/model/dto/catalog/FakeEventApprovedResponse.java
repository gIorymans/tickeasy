package com.tickeasy.booking.model.dto.catalog;

import java.util.UUID;

/**
 * Result of queueing a fake {@code EVENT_APPROVED}.
 *
 * @param eventId envelope {@code event_id}; send the same message again through Kafka tooling to
 *     check inbox deduplication
 * @param catalogEventId event the snapshot describes
 * @param topic Kafka topic the outbox relay publishes to
 */
public record FakeEventApprovedResponse(UUID eventId, String catalogEventId, String topic) {}
