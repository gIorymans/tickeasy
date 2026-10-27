package com.tickeasy.common.idempotency;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * State stored for one idempotency key.
 *
 * @param state processing state
 * @param token random id of the request that claimed the key; guards against releasing or
 *     completing a key that has since expired and been claimed by another request
 * @param fingerprint hash of the original request, used to reject a reused key
 * @param statusCode stored HTTP status, null while in progress
 * @param headers stored response headers, null while in progress
 * @param body stored response body as JSON text, null while in progress or for an empty body
 */
public record IdempotencyRecord(
    State state,
    String token,
    String fingerprint,
    Integer statusCode,
    Map<String, List<String>> headers,
    String body) {

  public enum State {
    IN_PROGRESS,
    COMPLETED
  }

  public static IdempotencyRecord inProgress(String fingerprint) {
    return new IdempotencyRecord(
        State.IN_PROGRESS, UUID.randomUUID().toString(), fingerprint, null, null, null);
  }

  public IdempotencyRecord complete(
      int statusCode, Map<String, List<String>> headers, String body) {
    return new IdempotencyRecord(State.COMPLETED, token, fingerprint, statusCode, headers, body);
  }
}
