package com.tickeasy.catalog.cache;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Time-to-live and fail-open settings of the public read cache. */
@Component
@ConfigurationProperties("tickeasy.catalog.read-cache")
@Getter
@Setter
public class ReadCacheProperties {
  private boolean enabled = true;

  /** Upper bound of staleness if an eviction is missed; writes evict the entry explicitly. */
  private Duration eventDetailTtl = Duration.ofMinutes(5);

  /** Search results are already eventually consistent with the index synchronization. */
  private Duration eventListTtl = Duration.ofSeconds(30);

  /** Suggestions come from the same index as the list, so they tolerate the same staleness. */
  private Duration eventSuggestionTtl = Duration.ofSeconds(30);

  /** Redis is skipped for this long after a failure so an outage costs one timeout, not many. */
  private Duration redisRetryAfter = Duration.ofSeconds(1);

  /** Consecutive Redis command failures required before opening the bypass circuit breaker. */
  private int failureThreshold = 5;

  /** When enabled, keeps a short-lived in-memory Caffeine cache in front of Redis. */
  private boolean l1Enabled = true;

  /** L1 TTL for event detail (in-memory). Short-lived to bound staleness across instances. */
  private Duration l1EventDetailTtl = Duration.ofSeconds(30);

  /** L1 TTL for event list (in-memory). Very short-lived to reflect newly published events. */
  private Duration l1EventListTtl = Duration.ofSeconds(5);

  /** L1 TTL for suggestions (in-memory), as short as the list one. */
  private Duration l1EventSuggestionTtl = Duration.ofSeconds(5);

  /** Maximum number of event details cached in JVM heap memory. */
  private long l1DetailMaxSize = 2000L;

  /** Maximum number of event list queries cached in JVM heap memory. */
  private long l1ListMaxSize = 500L;

  /** Maximum number of suggestion keywords cached in JVM heap memory. */
  private long l1SuggestionMaxSize = 2000L;
}
