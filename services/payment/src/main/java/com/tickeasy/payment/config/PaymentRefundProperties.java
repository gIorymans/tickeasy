package com.tickeasy.payment.config;

import jakarta.validation.constraints.Min;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "tickeasy.payment.refund")
public record PaymentRefundProperties(
    @Min(1) Integer maxAttempts,
    Duration initialRetryDelay,
    Duration maxRetryDelay,
    Duration statusQueryDelay,
    Duration reconcileInterval) {

  private static final int DEFAULT_MAX_ATTEMPTS = 5;
  private static final Duration DEFAULT_INITIAL_RETRY_DELAY = Duration.ofSeconds(30);
  private static final Duration DEFAULT_MAX_RETRY_DELAY = Duration.ofMinutes(15);
  private static final Duration DEFAULT_STATUS_QUERY_DELAY = Duration.ofSeconds(30);
  private static final Duration DEFAULT_RECONCILE_INTERVAL = Duration.ofSeconds(15);

  public PaymentRefundProperties {
    if (maxAttempts == null) {
      maxAttempts = DEFAULT_MAX_ATTEMPTS;
    }
    if (initialRetryDelay == null) {
      initialRetryDelay = DEFAULT_INITIAL_RETRY_DELAY;
    }
    if (maxRetryDelay == null) {
      maxRetryDelay = DEFAULT_MAX_RETRY_DELAY;
    }
    if (statusQueryDelay == null) {
      statusQueryDelay = DEFAULT_STATUS_QUERY_DELAY;
    }
    if (reconcileInterval == null) {
      reconcileInterval = DEFAULT_RECONCILE_INTERVAL;
    }
  }
}
