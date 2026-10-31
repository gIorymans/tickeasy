package com.tickeasy.identity.ratelimit;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Annotation to enforce rate limiting on sensitive operations (such as login). Evaluates the given
 * SpEL expression on method arguments to build Redis lock and failure keys.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Documented
public @interface RateLimited {

  /**
   * Name/namespace of the rate limiter (e.g. "auth"). Redis keys will be formatted as {@code
   * identity:{name}:fail:{key}} and {@code identity:{name}:lock:{key}}.
   */
  String name() default "auth";

  /**
   * SpEL expression to evaluate the unique key from method arguments. E.g. {@code
   * "#request.email().trim().toLowerCase()"}.
   */
  String key();

  /**
   * Maximum failed attempts before locking. If empty, resolves from configuration property {@code
   * tickeasy.auth.login-max-failures} (default: 5).
   */
  String maxFailures() default "";

  /**
   * Lock duration once maxFailures is reached (e.g. "15m"). If empty, resolves from configuration
   * property {@code tickeasy.auth.login-lock-duration} (default: "15m").
   */
  String lockDuration() default "";

  /** Names of ErrorCode constants that count as failed attempts. */
  String[] countOn() default {"AUTH_INVALID_CREDENTIALS"};
}
