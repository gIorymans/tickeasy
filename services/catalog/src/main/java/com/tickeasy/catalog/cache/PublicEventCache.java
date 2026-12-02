package com.tickeasy.catalog.cache;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Multi-level cache of the public event read path (detail, list and suggestions): - L1: In-memory
 * Caffeine cache (fastest, zero network I/O). - L2: Distributed Redis cache (shared across
 * instances).
 *
 * <p>Keys carry a schema version; raise it when a cached response changes incompatibly. Any code
 * that changes what a buyer can see of an event (content, sessions, ticket types, price, sales
 * pause, publication, cancellation) must call {@link #evictDetail(String)} after the write.
 */
@Component
@Slf4j
public class PublicEventCache {
  private static final String DETAIL_PREFIX = "catalog:event:detail:v2:";
  private static final String LIST_PREFIX = "catalog:event:list:v2:";
  private static final String SUGGESTION_PREFIX = "catalog:event:suggestion:v1:";
  private static final long FOLLOWER_WAIT_MS = 3_000;
  private static final long INCIDENT_COOLDOWN_NANOS = TimeUnit.MILLISECONDS.toNanos(500);

  private final RedisService redis;
  private final ReadCacheProperties properties;
  private final MeterRegistry meters;
  private final ObservationRegistry observations;
  private final Cache<String, PublicEventDetailResponse> detailL1Cache;
  private final Cache<String, PageResponse<PublicEventSummaryResponse>> listL1Cache;
  private final Cache<String, List<PublicEventSuggestionResponse>> suggestionL1Cache;
  private final ConcurrentMap<String, CompletableFuture<Object>> inFlightLoads =
      new ConcurrentHashMap<>();
  private final AtomicLong redisRetryAtNanos = new AtomicLong(System.nanoTime());
  private final AtomicInteger consecutiveFailures = new AtomicInteger();
  private final AtomicLong lastFailureTimestampNanos = new AtomicLong(0L);

  public PublicEventCache(
      RedisService redis,
      ReadCacheProperties properties,
      MeterRegistry meters,
      ObservationRegistry observations) {
    this.redis = redis;
    this.properties = properties;
    this.meters = meters;
    this.observations = observations;
    this.detailL1Cache =
        Caffeine.newBuilder()
            .maximumSize(properties.getL1DetailMaxSize())
            .expireAfterWrite(properties.getL1EventDetailTtl())
            .build();
    this.listL1Cache =
        Caffeine.newBuilder()
            .maximumSize(properties.getL1ListMaxSize())
            .expireAfterWrite(properties.getL1EventListTtl())
            .build();
    this.suggestionL1Cache =
        Caffeine.newBuilder()
            .maximumSize(properties.getL1SuggestionMaxSize())
            .expireAfterWrite(properties.getL1EventSuggestionTtl())
            .build();
  }

  /** Returns the versioned detail key for a validated slug. */
  public String detailKey(String slug) {
    return DETAIL_PREFIX + slug;
  }

  /** Returns the versioned, bounded key for normalized search criteria. */
  public String listKey(String canonicalQuery) {
    return LIST_PREFIX + sha256(canonicalQuery);
  }

  /**
   * Returns the versioned, bounded key for a normalized suggestion keyword and result limit. The
   * search ignores case, so the key does too and "Hoa" and "hoa" share one entry.
   */
  public String suggestionKey(String normalizedKeyword, int limit) {
    return SUGGESTION_PREFIX + sha256(limit + "|" + normalizedKeyword.toLowerCase(Locale.ROOT));
  }

  /** Reads a detail entry; returns from L1 Caffeine if present, else L2 Redis, or null. */
  public PublicEventDetailResponse readDetail(String key) {
    if (!properties.isEnabled()) {
      return null;
    }
    if (properties.isL1Enabled()) {
      PublicEventDetailResponse l1Value = detailL1Cache.getIfPresent(key);
      if (l1Value != null) {
        count("event_detail", "l1_hit");
        return l1Value;
      }
    }
    Object value = read("event_detail", key);
    if (value instanceof PublicEventDetailResponse detail) {
      count("event_detail", "hit");
      return detail;
    }
    if (value != null) {
      dropUnreadable(key);
    }
    return null;
  }

  /** Reads a search page; returns from L1 Caffeine if present, else L2 Redis, or null. */
  @SuppressWarnings("unchecked")
  public PageResponse<PublicEventSummaryResponse> readList(String key) {
    if (!properties.isEnabled()) {
      return null;
    }
    if (properties.isL1Enabled()) {
      PageResponse<PublicEventSummaryResponse> l1Value = listL1Cache.getIfPresent(key);
      if (l1Value != null) {
        count("event_list", "l1_hit");
        return l1Value;
      }
    }
    Object value = read("event_list", key);
    if (value instanceof PageResponse<?> page) {
      count("event_list", "hit");
      return (PageResponse<PublicEventSummaryResponse>) page;
    }
    if (value != null) {
      dropUnreadable(key);
    }
    return null;
  }

  /** Reads suggestions; returns from L1 Caffeine if present, else L2 Redis, or null. */
  @SuppressWarnings("unchecked")
  public List<PublicEventSuggestionResponse> readSuggestions(String key) {
    if (!properties.isEnabled()) {
      return null;
    }
    if (properties.isL1Enabled()) {
      List<PublicEventSuggestionResponse> l1Value = suggestionL1Cache.getIfPresent(key);
      if (l1Value != null) {
        count("event_suggestion", "l1_hit");
        return l1Value;
      }
    }
    Object value = read("event_suggestion", key);
    if (value instanceof List<?> suggestions) {
      count("event_suggestion", "hit");
      return (List<PublicEventSuggestionResponse>) suggestions;
    }
    if (value != null) {
      dropUnreadable(key);
    }
    return null;
  }

  /**
   * Stores an existing detail with its configured TTL asynchronously; null values are never cached.
   */
  public void storeDetail(String key, PublicEventDetailResponse detail) {
    if (!properties.isEnabled() || detail == null) {
      return;
    }
    if (properties.isL1Enabled()) {
      detailL1Cache.put(key, detail);
    }
    CompletableFuture.runAsync(
        () -> {
          store("event_detail", key, detail, properties.getEventDetailTtl());
          count("event_detail", "load");
        });
  }

  /**
   * Stores a search page with its configured TTL asynchronously; Redis failures never fail the
   * request.
   */
  public void storeList(String key, PageResponse<PublicEventSummaryResponse> page) {
    if (!properties.isEnabled() || page == null) {
      return;
    }
    if (properties.isL1Enabled()) {
      listL1Cache.put(key, page);
    }
    CompletableFuture.runAsync(
        () -> {
          store("event_list", key, page, properties.getEventListTtl());
          count("event_list", "load");
        });
  }

  /**
   * Stores suggestions with their configured TTL asynchronously; an empty result is cached too, so
   * a keyword that matches nothing does not reach Elasticsearch on every keystroke.
   */
  public void storeSuggestions(String key, List<PublicEventSuggestionResponse> suggestions) {
    if (!properties.isEnabled() || suggestions == null) {
      return;
    }
    // A mutable list keeps its type in the Redis JSON; List.of and Stream.toList do not read back.
    List<PublicEventSuggestionResponse> value = new ArrayList<>(suggestions);
    if (properties.isL1Enabled()) {
      suggestionL1Cache.put(key, value);
    }
    CompletableFuture.runAsync(
        () -> {
          store("event_suggestion", key, value, properties.getEventSuggestionTtl());
          count("event_suggestion", "load");
        });
  }

  /**
   * Coalesces concurrent cache misses for one key onto a single in-flight future, waiting at most
   * three seconds. Followers receive the leader's loaded value directly in memory without
   * re-reading Redis or re-querying the backing store. Source failures propagate; the in-flight
   * entry is always removed when the leader finishes.
   */
  @SuppressWarnings("unchecked")
  public <T> T shareLoad(String name, String key, Supplier<T> loader) {
    if (!properties.isEnabled()) {
      return loader.get();
    }
    if (Thread.currentThread().isInterrupted()) {
      throw new IllegalStateException(
          "Interrupted while waiting for a cache load", new InterruptedException());
    }
    AtomicBoolean isLeader = new AtomicBoolean(false);
    CompletableFuture<Object> flight =
        inFlightLoads.computeIfAbsent(
            key,
            ignored -> {
              isLeader.set(true);
              return new CompletableFuture<>();
            });
    if (isLeader.get()) {
      Observation wait =
          Observation.start("catalog.cache.singleflight.wait", observations)
              .lowCardinalityKeyValue("cache", name)
              .lowCardinalityKeyValue("contended", "false")
              .lowCardinalityKeyValue("result", "acquired");
      wait.stop();
      try {
        T value = loader.get();
        flight.complete(value);
        return value;
      } catch (Throwable failure) {
        flight.completeExceptionally(failure);
        throw failure;
      } finally {
        inFlightLoads.remove(key, flight);
      }
    }

    count(name, "coalesced");
    Observation wait =
        Observation.start("catalog.cache.singleflight.wait", observations)
            .lowCardinalityKeyValue("cache", name)
            .lowCardinalityKeyValue("contended", "true");
    try (Observation.Scope ignored = wait.openScope()) {
      T shared = (T) flight.get(FOLLOWER_WAIT_MS, TimeUnit.MILLISECONDS);
      wait.lowCardinalityKeyValue("result", "shared");
      return shared;
    } catch (TimeoutException timeout) {
      wait.lowCardinalityKeyValue("result", "timeout");
      return loader.get();
    } catch (InterruptedException exception) {
      wait.error(exception);
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted while waiting for a cache load", exception);
    } catch (ExecutionException exception) {
      Throwable cause = exception.getCause();
      wait.error(cause != null ? cause : exception);
      if (cause instanceof RuntimeException runtimeException) {
        throw runtimeException;
      }
      if (cause instanceof Error error) {
        throw error;
      }
      throw new IllegalStateException("Cache load failed", cause);
    } finally {
      wait.stop();
    }
  }

  /**
   * Evicts the detail of a slug from both L1 and L2. Inside a transaction the eviction runs after
   * commit, otherwise a concurrent reader could re-cache the previous state between eviction and
   * commit. Never throws.
   */
  public void evictDetail(String slug) {
    if (slug == null) {
      return;
    }
    String key = detailKey(slug);
    if (properties.isL1Enabled()) {
      detailL1Cache.invalidate(key);
    }
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              if (properties.isL1Enabled()) {
                detailL1Cache.invalidate(key);
              }
              evict(key);
            }
          });
    } else {
      evict(key);
    }
  }

  private Object read(String name, String key) {
    if (!properties.isEnabled()) {
      return null;
    }
    if (!redisAvailable()) {
      count(name, "bypass");
      return null;
    }
    Observation observation =
        Observation.start("catalog.cache.redis.read", observations)
            .lowCardinalityKeyValue("cache", name);
    Object value;
    try (Observation.Scope ignored = observation.openScope()) {
      value = redis.get(key);
      consecutiveFailures.set(0);
      observation.lowCardinalityKeyValue("result", value == null ? "miss" : "hit");
      if (value != null) {
        putL1(name, key, value);
      }
    } catch (RuntimeException exception) {
      observation.error(exception);
      tripBreaker(exception);
      count(name, "error");
      return null;
    } finally {
      observation.stop();
    }
    if (value == null) {
      count(name, "miss");
    }
    return value;
  }

  private void store(String name, String key, Object value, Duration ttl) {
    if (!properties.isEnabled() || !redisAvailable()) {
      return;
    }
    Observation observation =
        Observation.start("catalog.cache.redis.write", observations)
            .lowCardinalityKeyValue("cache", name);
    try (Observation.Scope ignored = observation.openScope()) {
      redis.set(key, value, ttl);
      consecutiveFailures.set(0);
      putL1(name, key, value);
    } catch (RuntimeException exception) {
      if (properties.isL1Enabled()) {
        invalidateL1(key);
      }
      observation.error(exception);
      tripBreaker(exception);
    } finally {
      observation.stop();
    }
  }

  private void evict(String key) {
    if (!properties.isEnabled() || !redisAvailable()) {
      return;
    }
    try {
      redis.delete(key);
      consecutiveFailures.set(0);
    } catch (RuntimeException exception) {
      tripBreaker(exception);
    }
  }

  private void dropUnreadable(String key) {
    log.warn("Dropping unreadable cache entry {}", key);
    if (properties.isL1Enabled()) {
      invalidateL1(key);
    }
    evict(key);
  }

  @SuppressWarnings("unchecked")
  private void putL1(String name, String key, Object value) {
    if (!properties.isL1Enabled() || value == null) {
      return;
    }
    if ("event_detail".equals(name) && value instanceof PublicEventDetailResponse detail) {
      detailL1Cache.put(key, detail);
    } else if ("event_list".equals(name) && value instanceof PageResponse<?> page) {
      listL1Cache.put(key, (PageResponse<PublicEventSummaryResponse>) page);
    } else if ("event_suggestion".equals(name) && value instanceof List<?> suggestions) {
      suggestionL1Cache.put(key, (List<PublicEventSuggestionResponse>) suggestions);
    }
  }

  private void invalidateL1(String key) {
    detailL1Cache.invalidate(key);
    listL1Cache.invalidate(key);
    suggestionL1Cache.invalidate(key);
  }

  private void count(String name, String result) {
    meters.counter("catalog.read.cache", "cache", name, "result", result).increment();
  }

  private boolean redisAvailable() {
    return System.nanoTime() - redisRetryAtNanos.get() >= 0;
  }

  private void tripBreaker(RuntimeException exception) {
    if (isConnectionDead(exception)) {
      consecutiveFailures.set(0);
      redisRetryAtNanos.set(System.nanoTime() + properties.getRedisRetryAfter().toNanos());
      log.warn(
          "Redis connection failed completely; bypassing it for {}",
          properties.getRedisRetryAfter(),
          exception);
      return;
    }

    long now = System.nanoTime();
    long last = lastFailureTimestampNanos.get();
    if (now - last < INCIDENT_COOLDOWN_NANOS) {
      return;
    }
    if (lastFailureTimestampNanos.compareAndSet(last, now)) {
      int failures = consecutiveFailures.incrementAndGet();
      int threshold = Math.max(1, properties.getFailureThreshold());
      if (failures < threshold) {
        log.debug(
            "Transient Redis timeout incident ({}/{}); keeping cache active",
            failures,
            threshold,
            exception);
        return;
      }
      consecutiveFailures.set(0);
      redisRetryAtNanos.set(now + properties.getRedisRetryAfter().toNanos());
      log.warn(
          "Redis cache unavailable after {} consecutive timeout incidents; bypassing it for {}",
          failures,
          properties.getRedisRetryAfter(),
          exception);
    }
  }

  private boolean isConnectionDead(Throwable exception) {
    if (exception == null) {
      return false;
    }
    String name = exception.getClass().getName();
    String message = exception.getMessage() != null ? exception.getMessage().toLowerCase() : "";
    if (name.contains("ConnectionFailure") || name.contains("RedisConnectionException")) {
      return true;
    }
    if (message.contains("connection refused")
        || message.contains("unable to connect")
        || message.contains("unavailable")
        || message.contains("down")) {
      return true;
    }
    Throwable cause = exception.getCause();
    return cause != null && isConnectionDead(cause);
  }

  private static String sha256(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(hash);
    } catch (NoSuchAlgorithmException exception) {
      throw new IllegalStateException("SHA-256 is required by the Java platform", exception);
    }
  }
}
