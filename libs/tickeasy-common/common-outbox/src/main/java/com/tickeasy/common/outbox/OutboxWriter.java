package com.tickeasy.common.outbox;

import java.util.UUID;

/** Writes domain events to the outbox table so they commit atomically with business data. */
public interface OutboxWriter {

  /**
   * Appends an event to the outbox in the caller's transaction. The relay publishes it to Kafka
   * after the transaction commits; if the transaction rolls back, the event is discarded with it.
   *
   * @param message event to append
   * @return the generated {@code event_id} of the envelope
   * @throws IllegalStateException if no transaction is active, because the event would otherwise
   *     not be atomic with the business change
   * @throws OutboxException if the payload cannot be serialized
   */
  UUID write(OutboxMessage message);
}
