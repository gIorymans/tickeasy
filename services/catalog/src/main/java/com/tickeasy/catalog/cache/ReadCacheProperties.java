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

  /** Redis is skipped for this long after a failure so an outage costs one timeout, not many. */
  private Duration redisRetryAfter = Duration.ofSeconds(5);
}
