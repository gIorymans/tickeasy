package com.tickeasy.common.idempotency;

import java.time.Duration;
import java.util.Optional;

/** Storage of idempotency keys with atomic claim semantics. */
public interface IdempotencyStore {

  /**
   * Claims {@code key} with an in-progress record if nobody holds it.
   *
   * @param lockTimeout how long the claim survives if the request never completes or releases it
   * @return empty when the claim succeeded, otherwise the record currently stored for the key
   */
  Optional<IdempotencyRecord> tryAcquire(
      String key, IdempotencyRecord inProgress, Duration lockTimeout);

  /**
   * Replaces the in-progress claim with the completed response.
   *
   * @return false if the claim was no longer held, e.g. it expired before the request finished
   */
  boolean complete(
      String key, IdempotencyRecord inProgress, IdempotencyRecord completed, Duration ttl);

  /** Removes the claim so the client can retry; does nothing if the claim is no longer held. */
  void release(String key, IdempotencyRecord inProgress);
}
