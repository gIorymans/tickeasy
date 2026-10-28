package com.tickeasy.common.idempotency;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Makes a controller method idempotent on the {@code Idempotency-Key} request header.
 *
 * <p>The first request with a key runs the method and stores its response; a retry with the same
 * key and the same request replays that response without running the method again. The key is
 * scoped per authenticated account, so two users can never collide. The annotated method must
 * return {@link org.springframework.http.ResponseEntity}.
 *
 * <p>Errors:
 *
 * <ul>
 *   <li>{@code ERR_IDEMPOTENCY_KEY_REQUIRED} (400): header missing and {@link #required()} is true
 *   <li>{@code ERR_IDEMPOTENCY_KEY_INVALID} (400): header longer than 255 or has non-printable
 *       characters
 *   <li>{@code ERR_IDEMPOTENCY_KEY_REUSED} (422): key already used with a different request
 *   <li>{@code ERR_IDEMPOTENCY_REQUEST_IN_PROGRESS} (409): the first request is still running
 * </ul>
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface Idempotent {

  /** Operation name that namespaces the key, e.g. {@code orders.create}. */
  String scope();

  /**
   * How long a completed response is replayable, as an ISO-8601 duration such as {@code PT24H}.
   * Empty means {@code tickeasy.idempotency.response-ttl}.
   */
  String ttl() default "";

  /** When false, requests without the header run normally without idempotency protection. */
  boolean required() default true;
}
