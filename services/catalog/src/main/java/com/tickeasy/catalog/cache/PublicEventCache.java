package com.tickeasy.catalog.cache;

import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.MeterRegistry;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Cache of the public event read path: one entry per event slug and one per normalized search.
 *
 * <p>Keys carry a schema version; raise it when a cached response changes incompatibly. Any code
 * that changes what a buyer can see of an event (content, sessions, ticket types, price, sales
 * pause, publication, cancellation) must call {@link #evictDetail(String)} after the write.
 */
@Component
@Slf4j
@RequiredArgsConstructor
public class PublicEventCache {
  private static final String DETAIL_PREFIX = "catalog:event:detail:v2:";
  private static final String LIST_PREFIX = "catalog:event:list:v2:";
  private static final long FOLLOWER_WAIT_MS = 3_000;

  private final RedisService redis;
  private final ReadCacheProperties properties;
  private final MeterRegistry meters;
  private final ConcurrentMap<String, ReentrantLock> loadLocks = new ConcurrentHashMap<>();
  // Count callers before they start waiting so idle locks can be removed without splitting a key.
  private final Map<String, Integer> lockUsers = new HashMap<>();
  private final AtomicLong redisRetryAtNanos = new AtomicLong(System.nanoTime());

  /** Returns the versioned detail key for a validated slug. */
  public String detailKey(String slug) {
    return DETAIL_PREFIX + slug;
  }

  /** Returns the versioned, bounded key for normalized search criteria. */
  public String listKey(String canonicalQuery) {
    return LIST_PREFIX + sha256(canonicalQuery);
  }

  /** Reads a detail entry; null means a miss or unavailable Redis. */
  public PublicEventDetailResponse readDetail(String key) {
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

  /** Reads a search page; null means a miss or unavailable Redis. */
  @SuppressWarnings("unchecked")
  public PageResponse<PublicEventSummaryResponse> readList(String key) {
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

  /** Stores an existing detail with its configured TTL; null values are never cached. */
  public void storeDetail(String key, PublicEventDetailResponse detail) {
    if (!properties.isEnabled() || detail == null) {
      return;
    }
    store(key, detail, properties.getEventDetailTtl());
    count("event_detail", "load");
  }

  /** Stores a search page with its configured TTL; Redis failures never fail the request. */
  public void storeList(String key, PageResponse<PublicEventSummaryResponse> page) {
    if (!properties.isEnabled()) {
      return;
    }
    store(key, page, properties.getEventListTtl());
    count("event_list", "load");
  }

  /**
   * Serializes cache fills for one key, waiting at most three seconds. The service loader must
   * recheck Redis before querying the source, both after acquiring the lock and after a timeout.
   * Source failures propagate; the lock is always released if acquired.
   */
  public <T> T shareLoad(String name, String key, Supplier<T> loader) {
    if (!properties.isEnabled()) {
      return loader.get();
    }
    ReentrantLock lock = retainLock(key);
    boolean acquired = false;
    try {
      if (lock.isLocked()) {
        count(name, "coalesced");
      }
      acquired = lock.tryLock(FOLLOWER_WAIT_MS, TimeUnit.MILLISECONDS);
      return loader.get();
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("Interrupted while waiting for a cache load", exception);
    } finally {
      if (acquired) {
        lock.unlock();
      }
      releaseLock(key);
    }
  }

  private ReentrantLock retainLock(String key) {
    synchronized (loadLocks) {
      ReentrantLock lock = loadLocks.computeIfAbsent(key, ignored -> new ReentrantLock());
      int users = lockUsers.getOrDefault(key, 0);
      lockUsers.put(key, users + 1);
      return lock;
    }
  }

  private void releaseLock(String key) {
    synchronized (loadLocks) {
      int remaining = lockUsers.get(key) - 1;
      if (remaining == 0) {
        lockUsers.remove(key);
        loadLocks.remove(key);
      } else {
        lockUsers.put(key, remaining);
      }
    }
  }

  /**
   * Evicts the detail of a slug. Inside a transaction the eviction runs after commit, otherwise a
   * concurrent reader could re-cache the previous state between eviction and commit. Never throws.
   */
  public void evictDetail(String slug) {
    if (slug == null) {
      return;
    }
    if (TransactionSynchronizationManager.isSynchronizationActive()) {
      TransactionSynchronizationManager.registerSynchronization(
          new TransactionSynchronization() {
            @Override
            public void afterCommit() {
              evict(detailKey(slug));
            }
          });
    } else {
      evict(detailKey(slug));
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
    Object value;
    try {
      value = redis.get(key);
    } catch (RuntimeException exception) {
      tripBreaker(exception);
      count(name, "error");
      return null;
    }
    if (value == null) {
      count(name, "miss");
    }
    return value;
  }

  private void store(String key, Object value, Duration ttl) {
    if (!properties.isEnabled() || !redisAvailable()) {
      return;
    }
    try {
      redis.set(key, value, ttl);
    } catch (RuntimeException exception) {
      tripBreaker(exception);
    }
  }

  private void evict(String key) {
    if (!properties.isEnabled() || !redisAvailable()) {
      return;
    }
    try {
      redis.delete(key);
    } catch (RuntimeException exception) {
      tripBreaker(exception);
    }
  }

  private void dropUnreadable(String key) {
    log.warn("Dropping unreadable cache entry {}", key);
    evict(key);
  }

  private void count(String name, String result) {
    meters.counter("catalog.read.cache", "cache", name, "result", result).increment();
  }

  private boolean redisAvailable() {
    return System.nanoTime() - redisRetryAtNanos.get() >= 0;
  }

  private void tripBreaker(RuntimeException exception) {
    redisRetryAtNanos.set(System.nanoTime() + properties.getRedisRetryAfter().toNanos());
    log.warn(
        "Redis cache unavailable; bypassing it for {}", properties.getRedisRetryAfter(), exception);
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
