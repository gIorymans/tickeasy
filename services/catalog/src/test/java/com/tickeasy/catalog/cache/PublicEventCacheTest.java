package com.tickeasy.catalog.cache;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

class PublicEventCacheTest {
  private final RedisService redis = mock(RedisService.class);
  private final ReadCacheProperties properties = new ReadCacheProperties();
  private final PublicEventCache cache =
      new PublicEventCache(redis, properties, new SimpleMeterRegistry());

  @Test
  void concurrentMissesShareOneLoad() throws Exception {
    MeterRegistry meters = mock(MeterRegistry.class);
    CountDownLatch joined = new CountDownLatch(1);
    when(meters.counter("catalog.read.cache", "cache", "event_list", "result", "coalesced"))
        .thenAnswer(
            call -> {
              joined.countDown();
              return mock(Counter.class);
            });
    PublicEventCache coordinatedCache = new PublicEventCache(redis, properties, meters);
    CountDownLatch loading = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    AtomicInteger loads = new AtomicInteger();
    AtomicReference<String> stored = new AtomicReference<>();
    Supplier<String> loader =
        () -> {
          String cached = stored.get();
          if (cached != null) {
            return cached;
          }
          loads.incrementAndGet();
          loading.countDown();
          await(release);
          stored.set("page");
          return "page";
        };
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var first = executor.submit(() -> coordinatedCache.shareLoad("event_list", "key", loader));
      assertThat(loading.await(2, TimeUnit.SECONDS)).isTrue();
      var second = executor.submit(() -> coordinatedCache.shareLoad("event_list", "key", loader));
      try {
        assertThat(joined.await(2, TimeUnit.SECONDS)).isTrue();
      } finally {
        release.countDown();
      }
      assertThat(first.get(2, TimeUnit.SECONDS)).isEqualTo("page");
      assertThat(second.get(2, TimeUnit.SECONDS)).isEqualTo("page");
      assertThat(loads).hasValue(1);
    } finally {
      release.countDown();
    }
  }

  @Test
  void failingLoadReleasesLockSoNextRequestCanRetry() throws Exception {
    IllegalStateException failure = new IllegalStateException("source down");
    assertThatThrownBy(
            () ->
                cache.shareLoad(
                    "event_detail",
                    "key",
                    () -> {
                      throw failure;
                    }))
        .isSameAs(failure);
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var next = executor.submit(() -> cache.shareLoad("event_detail", "key", () -> "recovered"));
      assertThat(next.get(2, TimeUnit.SECONDS)).isEqualTo("recovered");
    }
  }

  @Test
  void differentKeysCanLoadIndependently() throws Exception {
    CountDownLatch loading = new CountDownLatch(1);
    CountDownLatch release = new CountDownLatch(1);
    Supplier<String> firstLoader =
        () -> {
          loading.countDown();
          await(release);
          return "first";
        };
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var first = executor.submit(() -> cache.shareLoad("event_list", "first", firstLoader));
      try {
        assertThat(loading.await(2, TimeUnit.SECONDS)).isTrue();
        var second = executor.submit(() -> cache.shareLoad("event_list", "second", () -> "second"));
        assertThat(second.get(1, TimeUnit.SECONDS)).isEqualTo("second");
        assertThat(release.getCount()).isEqualTo(1);
      } finally {
        release.countDown();
      }
      assertThat(first.get(2, TimeUnit.SECONDS)).isEqualTo("first");
    }
  }

  @Test
  void interruptedRequestKeepsInterruptFlagAndDoesNotLoadSource() throws Exception {
    AtomicInteger loads = new AtomicInteger();
    Supplier<String> loader =
        () -> {
          loads.incrementAndGet();
          return "unexpected";
        };
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var interrupted =
          executor.submit(
              () -> {
                Thread.currentThread().interrupt();
                assertThatThrownBy(() -> cache.shareLoad("event_list", "key", loader))
                    .isInstanceOf(IllegalStateException.class)
                    .hasCauseInstanceOf(InterruptedException.class);
                return Thread.currentThread().isInterrupted();
              });
      assertThat(interrupted.get(2, TimeUnit.SECONDS)).isTrue();
    }
    assertThat(loads).hasValue(0);
    assertThat(cache.shareLoad("event_list", "key", () -> "recovered")).isEqualTo("recovered");
  }

  @Test
  void detailEvictionWaitsForTransactionCommit() {
    TransactionSynchronizationManager.initSynchronization();
    try {
      cache.evictDetail("concert");
      verifyNoInteractions(redis);
      List<TransactionSynchronization> callbacks =
          TransactionSynchronizationManager.getSynchronizations();
      assertThat(callbacks).hasSize(1);
      callbacks.getFirst().afterCommit();
      verify(redis).delete(cache.detailKey("concert"));
    } finally {
      TransactionSynchronizationManager.clearSynchronization();
    }
  }

  @Test
  void rolledBackTransactionDoesNotEvictDetail() {
    TransactionSynchronizationManager.initSynchronization();
    try {
      cache.evictDetail("concert");
      List<TransactionSynchronization> callbacks =
          TransactionSynchronizationManager.getSynchronizations();
      callbacks.getFirst().afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK);
      verifyNoInteractions(redis);
    } finally {
      TransactionSynchronizationManager.clearSynchronization();
    }
  }

  @Test
  void existingDetailUsesExactConfiguredTtl() {
    properties.setEventDetailTtl(Duration.ofSeconds(123));
    PublicEventDetailResponse detail = mock(PublicEventDetailResponse.class);
    cache.storeDetail("detail", detail);
    verify(redis).set("detail", detail, Duration.ofSeconds(123));
    when(redis.get("detail")).thenReturn(detail);
    assertThat(cache.readDetail("detail")).isSameAs(detail);
  }

  @Test
  void missingDetailIsNotCached() {
    cache.storeDetail("detail", null);
    verifyNoInteractions(redis);
  }

  @Test
  void listUsesExactConfiguredTtlIncludingEmptyPages() {
    properties.setEventListTtl(Duration.ofSeconds(17));
    PageResponse<PublicEventSummaryResponse> page = PageResponse.of(List.of(), 0, 20, 0);
    cache.storeList("list", page);
    verify(redis).set("list", page, Duration.ofSeconds(17));
  }

  @Test
  void incompatibleCacheEntryIsEvictedAndTreatedAsMiss() {
    when(redis.get("detail")).thenReturn("old schema");
    assertThat(cache.readDetail("detail")).isNull();
    verify(redis).delete("detail");
  }

  @Test
  void writeFailureDoesNotEscapeOrCauseImmediateRedisRetry() {
    doThrow(new IllegalStateException("Redis down"))
        .when(redis)
        .set(anyString(), any(), any(Duration.class));
    PageResponse<PublicEventSummaryResponse> page = PageResponse.of(List.of(), 0, 20, 0);
    cache.storeList("list", page);
    assertThat(cache.readList("list")).isNull();
    cache.evictDetail("concert");
    verify(redis).set(eq("list"), eq(page), any(Duration.class));
    org.mockito.Mockito.verifyNoMoreInteractions(redis);
  }

  private static void await(CountDownLatch latch) {
    try {
      if (!latch.await(2, TimeUnit.SECONDS)) {
        throw new IllegalStateException("Timed out waiting for test load release");
      }
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(exception);
    }
  }
}
