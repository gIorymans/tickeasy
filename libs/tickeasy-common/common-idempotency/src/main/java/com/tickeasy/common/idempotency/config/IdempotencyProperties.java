package com.tickeasy.common.idempotency.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickeasy.idempotency")
public class IdempotencyProperties {

  private boolean enabled;
  private String headerName = "Idempotency-Key";
  private String keyPrefix = "idempotency";

  /** How long a completed response can be replayed when the annotation sets no ttl. */
  private Duration responseTtl = Duration.ofHours(24);

  /**
   * How long an unfinished request holds its key. Must exceed the slowest expected execution,
   * otherwise a retry could run the operation a second time.
   */
  private Duration lockTimeout = Duration.ofMinutes(1);

  public boolean isEnabled() {
    return enabled;
  }

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public String getHeaderName() {
    return headerName;
  }

  public void setHeaderName(String headerName) {
    this.headerName = headerName;
  }

  public String getKeyPrefix() {
    return keyPrefix;
  }

  public void setKeyPrefix(String keyPrefix) {
    this.keyPrefix = keyPrefix;
  }

  public Duration getResponseTtl() {
    return responseTtl;
  }

  public void setResponseTtl(Duration responseTtl) {
    this.responseTtl = responseTtl;
  }

  public Duration getLockTimeout() {
    return lockTimeout;
  }

  public void setLockTimeout(Duration lockTimeout) {
    this.lockTimeout = lockTimeout;
  }
}
