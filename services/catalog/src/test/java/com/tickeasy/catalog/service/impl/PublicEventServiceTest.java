package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionRequest;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.FeaturedEvent;
import com.tickeasy.catalog.model.mapper.PublicEventMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.FeaturedEventRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.search.EventSearchClient;
import com.tickeasy.catalog.search.EventSearchDocument;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import io.micrometer.observation.ObservationRegistry;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PublicEventServiceTest {
  private final RedisService redis = mock(RedisService.class);
  private final EventRepository events = mock(EventRepository.class);
  private final EventSessionRepository sessions = mock(EventSessionRepository.class);
  private final EventSearchClient search = mock(EventSearchClient.class);
  private final ReadCacheProperties properties = new ReadCacheProperties();
  private final Map<String, Object> entries = new ConcurrentHashMap<>();
  private final SimpleMeterRegistry meters = new SimpleMeterRegistry();
  private PublicEventCache cache;
  private PublicEventServiceImpl service;

  @BeforeEach
  void setUp() {
    when(redis.get(anyString())).thenAnswer(call -> entries.get(call.getArgument(0)));
    doAnswer(call -> entries.put(call.getArgument(0), call.getArgument(1)))
        .when(redis)
        .set(anyString(), any(), any(Duration.class));
    doAnswer(call -> entries.remove(call.getArgument(0))).when(redis).delete(anyString());
    cache = new PublicEventCache(redis, properties, meters, ObservationRegistry.NOOP);
    service =
        new PublicEventServiceImpl(
            search,
            cache,
            new PublicEventMapper(),
            events,
            sessions,
            mock(CategoryRepository.class),
            mock(SeatMapRepository.class),
            ObservationRegistry.NOOP,
            mock(FeaturedEventRepository.class));
  }

  @Test
  void detailMissLoadsMongoThenHitsCacheAndReloadsAfterEviction() {
    Event event = publicEvent();
    when(events.findBySlugAndStatusInAndDeletedAtIsNull(
            "concert", PublicEventServiceImpl.DETAIL_STATUSES))
        .thenReturn(Optional.of(event));
    when(sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId()))
        .thenReturn(List.of());

    var first = service.get("concert");
    assertThat(first.status()).isEqualTo(EventStatus.PUBLISHED);
    assertThat(service.get("concert")).isSameAs(first);
    verify(events)
        .findBySlugAndStatusInAndDeletedAtIsNull("concert", PublicEventServiceImpl.DETAIL_STATUSES);

    // The first load is written to Redis and L1 in the background; let that finish before
    // evicting, or a slow runner writes the old detail back after the eviction.
    awaitDetailWrites(1);
    cache.evictDetail("concert");
    event.setStatus(EventStatus.CANCELLED);
    assertThat(service.get("concert").status()).isEqualTo(EventStatus.CANCELLED);
    verify(events, times(2))
        .findBySlugAndStatusInAndDeletedAtIsNull("concert", PublicEventServiceImpl.DETAIL_STATUSES);
  }

  @Test
  void unknownSlugIsNeverCachedOrUsedToLoadRelatedDocuments() {
    when(events.findBySlugAndStatusInAndDeletedAtIsNull(
            "missing", PublicEventServiceImpl.DETAIL_STATUSES))
        .thenReturn(Optional.empty());
    for (int attempt = 0; attempt < 2; attempt++) {
      assertThatThrownBy(() -> service.get("missing"))
          .isInstanceOfSatisfying(
              EventException.class,
              error ->
                  assertThat(error.getErrorCode()).isEqualTo(ErrorCode.CATALOG_EVENT_NOT_FOUND));
    }
    verify(events, times(2))
        .findBySlugAndStatusInAndDeletedAtIsNull("missing", PublicEventServiceImpl.DETAIL_STATUSES);
    verifyNoInteractions(sessions);
    verify(redis, never()).set(anyString(), any(), any(Duration.class));
    assertThat(entries).isEmpty();
  }

  @Test
  void redisFailureStillReturnsMongoData() {
    when(redis.get(anyString())).thenThrow(new IllegalStateException("Redis unavailable"));
    Event event = publicEvent();
    when(events.findBySlugAndStatusInAndDeletedAtIsNull(
            "concert", PublicEventServiceImpl.DETAIL_STATUSES))
        .thenReturn(Optional.of(event));
    when(sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId()))
        .thenReturn(List.of());

    assertThat(service.get("concert").slug()).isEqualTo("concert");
    verify(redis).get(anyString());
    assertThat(entries).isEmpty();
  }

  @Test
  void featuredListingFollowsTheAdminPinOrder() {
    FeaturedEventRepository pins = mock(FeaturedEventRepository.class);
    service =
        new PublicEventServiceImpl(
            search,
            cache,
            new PublicEventMapper(),
            events,
            sessions,
            mock(CategoryRepository.class),
            mock(SeatMapRepository.class),
            ObservationRegistry.NOOP,
            pins);
    UUID first = UUID.randomUUID();
    UUID second = UUID.randomUUID();
    UUID unpinned = UUID.randomUUID();
    // The search order (nearest session first) differs from the order the admin set.
    when(search.search(any(), any()))
        .thenReturn(
            new EventSearchClient.Result(
                List.of(indexed(second), indexed(unpinned), indexed(first)), 3));
    when(pins.findAllByOrderByDisplayOrderAsc())
        .thenReturn(
            List.of(
                FeaturedEvent.builder().eventId(first).displayOrder(1).build(),
                FeaturedEvent.builder().eventId(second).displayOrder(2).build()));
    PublicEventQuery query = new PublicEventQuery();
    query.setFeatured(true);

    var page = service.list(query);

    assertThat(page.getContent())
        .extracting(PublicEventSummaryResponse::id)
        .containsExactly(first.toString(), second.toString(), unpinned.toString());
    assertThat(page.getTotalElements()).isEqualTo(3);
  }

  private static EventSearchDocument indexed(UUID eventId) {
    return EventSearchDocument.builder()
        .eventId(eventId.toString())
        .slug(eventId.toString())
        .build();
  }

  @Test
  void normalizedListRequestsShareCachedPage() {
    when(search.search(any(), any())).thenReturn(new EventSearchClient.Result(List.of(), 23));
    PublicEventQuery first = new PublicEventQuery();
    first.setQ("  Live   MUSIC  ");
    PublicEventQuery equivalent = new PublicEventQuery();
    equivalent.setQ("live music");

    var page = service.list(first);
    assertThat(service.list(equivalent)).isSameAs(page);
    assertThat(page.getTotalElements()).isEqualTo(23);
    verify(search).search(any(), any());
  }

  @Test
  void sourceFailureIsNotCachedAndNextRequestCanRetry() {
    when(search.search(any(), any()))
        .thenThrow(new EventException(ErrorCode.CATALOG_EVENT_SEARCH_UNAVAILABLE))
        .thenReturn(new EventSearchClient.Result(List.of(), 0));
    assertThatThrownBy(() -> service.list(new PublicEventQuery()))
        .isInstanceOf(EventException.class);
    assertThat(entries).isEmpty();
    assertThat(service.list(new PublicEventQuery()).getContent()).isEmpty();
    verify(search, times(2)).search(any(), any());
  }

  @Test
  void disabledCacheAlwaysLoadsSource() {
    properties.setEnabled(false);
    when(search.search(any(), any())).thenReturn(new EventSearchClient.Result(List.of(), 0));
    service.list(new PublicEventQuery());
    service.list(new PublicEventQuery());
    verifyNoInteractions(redis);
    verify(search, times(2)).search(any(), any());
  }

  @ParameterizedTest
  @ValueSource(booleans = {false, true})
  void waitingRequestRechecksRedisBeforeLoadingSource(boolean detailRequest) throws Exception {
    CountDownLatch sourceStarted = new CountDownLatch(1);
    CountDownLatch releaseSource = new CountDownLatch(1);
    CountDownLatch followerMissed = new CountDownLatch(1);
    AtomicInteger reads = new AtomicInteger();
    when(redis.get(anyString()))
        .thenAnswer(
            call -> {
              Object cached = entries.get(call.getArgument(0));
              if (reads.incrementAndGet() == 3) {
                followerMissed.countDown();
              }
              return cached;
            });
    Event event = publicEvent();
    when(events.findBySlugAndStatusInAndDeletedAtIsNull(
            "concert", PublicEventServiceImpl.DETAIL_STATUSES))
        .thenAnswer(
            call -> {
              sourceStarted.countDown();
              await(releaseSource);
              return Optional.of(event);
            });
    when(sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId()))
        .thenReturn(List.of());
    when(search.search(any(), any()))
        .thenAnswer(
            call -> {
              sourceStarted.countDown();
              await(releaseSource);
              return new EventSearchClient.Result(List.of(), 23);
            });

    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var first = executor.submit(() -> loadRequest(detailRequest));
      try {
        assertThat(sourceStarted.await(2, TimeUnit.SECONDS)).isTrue();
        var second = executor.submit(() -> loadRequest(detailRequest));
        assertThat(followerMissed.await(2, TimeUnit.SECONDS)).isTrue();
        releaseSource.countDown();
        assertThat(second.get(2, TimeUnit.SECONDS)).isSameAs(first.get(2, TimeUnit.SECONDS));
      } finally {
        releaseSource.countDown();
      }
    }
    // Under in-flight coalescing, followers receive the shared memory future
    // directly without re-reading Redis
    assertThat(reads).hasValue(3);
    if (detailRequest) {
      verify(events)
          .findBySlugAndStatusInAndDeletedAtIsNull(
              "concert", PublicEventServiceImpl.DETAIL_STATUSES);
    } else {
      verify(search).search(any(), any());
    }
  }

  @ParameterizedTest
  @ValueSource(booleans = {false, true})
  void timedOutRequestRechecksRedisBeforeFallingBackToSource(boolean filledByAnotherInstance)
      throws Exception {
    CountDownLatch sourceStarted = new CountDownLatch(1);
    CountDownLatch releaseSource = new CountDownLatch(1);
    AtomicInteger reads = new AtomicInteger();
    AtomicInteger loads = new AtomicInteger();
    PageResponse<PublicEventSummaryResponse> otherInstancePage =
        PageResponse.of(List.of(), 0, 20, 42);
    when(redis.get(anyString()))
        .thenAnswer(
            call -> {
              if (reads.incrementAndGet() == 4 && filledByAnotherInstance) {
                return otherInstancePage;
              }
              return entries.get(call.getArgument(0));
            });
    when(search.search(any(), any()))
        .thenAnswer(
            call -> {
              if (loads.incrementAndGet() == 1) {
                sourceStarted.countDown();
                await(releaseSource);
              }
              return new EventSearchClient.Result(List.of(), 23);
            });
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var first = executor.submit(() -> service.list(new PublicEventQuery()));
      try {
        assertThat(sourceStarted.await(2, TimeUnit.SECONDS)).isTrue();
        var follower = executor.submit(() -> service.list(new PublicEventQuery()));
        var page = follower.get(5, TimeUnit.SECONDS);
        assertThat(releaseSource.getCount()).isEqualTo(1);
        assertThat(reads).hasValue(4);
        if (filledByAnotherInstance) {
          assertThat(page).isSameAs(otherInstancePage);
          assertThat(loads).hasValue(1);
        } else {
          assertThat(page.getTotalElements()).isEqualTo(23);
          assertThat(loads).hasValue(2);
        }
      } finally {
        releaseSource.countDown();
      }
      first.get(2, TimeUnit.SECONDS);
    }
  }

  @Test
  void suggestionsQueryElasticsearchOncePerKeywordAndLimit() {
    when(search.suggest(anyString(), org.mockito.ArgumentMatchers.anyInt(), any()))
        .thenReturn(
            new EventSearchClient.Result(
                List.of(
                    EventSearchDocument.builder()
                        .eventId("event-1")
                        .slug("concert")
                        .nameVi("Hoa nhac")
                        .nameEn("Concert")
                        .build()),
                1));

    var first = service.suggest(suggestion("  Hoa  ", 5));
    assertThat(first).singleElement().satisfies(hit -> assertThat(hit.slug()).isEqualTo("concert"));
    // The same keyword, whatever its spacing or case, and the same limit come from the cache.
    assertThat(service.suggest(suggestion("hoa", 5))).isEqualTo(first);
    verify(search, times(1)).suggest(eq("Hoa"), eq(5), any());
    verify(search, never()).suggest(eq("hoa"), eq(5), any());

    // Another limit returns a different number of hits, so it has its own entry.
    service.suggest(suggestion("hoa", 3));
    verify(search, times(1)).suggest(eq("hoa"), eq(3), any());
  }

  @Test
  void emptySuggestionsAreCachedToo() {
    when(search.suggest(anyString(), org.mockito.ArgumentMatchers.anyInt(), any()))
        .thenReturn(new EventSearchClient.Result(List.of(), 0));

    assertThat(service.suggest(suggestion("zz", 5))).isEmpty();
    assertThat(service.suggest(suggestion("zz", 5))).isEmpty();
    verify(search, times(1)).suggest(eq("zz"), eq(5), any());
  }

  private static PublicEventSuggestionRequest suggestion(String keyword, int limit) {
    PublicEventSuggestionRequest request = new PublicEventSuggestionRequest();
    request.setQ(keyword);
    request.setLimit(limit);
    return request;
  }

  private Object loadRequest(boolean detailRequest) {
    if (detailRequest) {
      return service.get("concert");
    }
    return service.list(new PublicEventQuery());
  }

  private static void await(CountDownLatch latch) {
    try {
      if (!latch.await(10, TimeUnit.SECONDS)) {
        throw new IllegalStateException("Timed out waiting for test source release");
      }
    } catch (InterruptedException exception) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException(exception);
    }
  }

  private Event publicEvent() {
    return Event.builder()
        .id(UUID.randomUUID())
        .slug("concert")
        .status(EventStatus.PUBLISHED)
        .build();
  }

  /** Waits until the cache has finished the given number of background detail writes. */
  private void awaitDetailWrites(int writes) {
    long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
    while (meters.counter("catalog.read.cache", "cache", "event_detail", "result", "load").count()
        < writes) {
      if (System.nanoTime() > deadline) {
        throw new AssertionError("Background cache write did not finish");
      }
      Thread.onSpinWait();
    }
  }
}
