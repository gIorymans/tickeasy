package com.tickeasy.common.outbox;

import com.tickeasy.common.event.EventEnvelope;
import java.util.UUID;
import java.util.function.Consumer;

/**
 * Deduplicates Kafka events per consumer by {@code event_id}, so redelivered or replayed messages
 * do not apply their side effects twice.
 */
public interface InboxService {

  /**
   * Runs {@code handler} at most once per ({@code consumer}, {@code event_id}). The inbox mark and
   * every database write of the handler commit in one new or joined transaction; if the handler
   * throws, both roll back and the exception propagates so the Kafka error handler can retry.
   *
   * @param consumer stable consumer name, e.g. {@code notification.order-confirmation}
   * @param envelope received event
   * @param handler business handling of the event
   * @return true if the handler ran, false if the event had already been processed
   */
  boolean processOnce(String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler);

  /**
   * Records the event as processed in the caller's transaction, for handlers that manage their own
   * transaction.
   *
   * @return true on first processing, false if the event was already recorded
   * @throws IllegalStateException if no transaction is active
   */
  boolean markProcessed(String consumer, UUID eventId, String eventType);
}
