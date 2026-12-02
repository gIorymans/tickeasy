package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionRequest;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.FeaturedEvent;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.PublicEventMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.FeaturedEventRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.search.EventSearchClient;
import com.tickeasy.catalog.search.EventSearchCriteria;
import com.tickeasy.catalog.search.EventSearchDocument;
import com.tickeasy.catalog.service.PublicEventService;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import io.micrometer.observation.Observation;
import io.micrometer.observation.ObservationRegistry;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Public read path. Lists and suggestions come from the Elasticsearch projection of PUBLISHED
 * events; the detail comes from MongoDB. All three sit behind a Redis read-through cache.
 */
@Service
@RequiredArgsConstructor
public class PublicEventServiceImpl implements PublicEventService {
  /**
   * Statuses whose detail page is public. Completed and cancelled events stay reachable so buyers
   * holding tickets can read the notice; they are never listed or suggested.
   */
  static final Set<EventStatus> DETAIL_STATUSES =
      Set.of(
          EventStatus.APPROVED,
          EventStatus.PUBLISHED,
          EventStatus.COMPLETED,
          EventStatus.CANCELLED);

  /** Upper bound of the city picker, well above the number of cities in Vietnam. */
  private static final int MAX_CITIES = 100;

  private static final ExecutorService DETAIL_QUERY_EXECUTOR =
      Executors.newVirtualThreadPerTaskExecutor();

  private final EventSearchClient search;
  private final PublicEventCache cache;
  private final PublicEventMapper mapper;
  private final EventRepository events;
  private final EventSessionRepository sessions;
  private final CategoryRepository categories;
  private final SeatMapRepository seatMaps;
  private final ObservationRegistry observations;
  private final FeaturedEventRepository featuredEvents;

  @Override
  public PageResponse<PublicEventSummaryResponse> list(PublicEventQuery query) {
    EventSearchCriteria criteria = EventSearchCriteria.from(query);
    String key = cache.listKey(criteria.canonical());
    PageResponse<PublicEventSummaryResponse> cached = cache.readList(key);
    if (cached != null) {
      return cached;
    }
    return cache.shareLoad("event_list", key, () -> loadPage(criteria, key));
  }

  @Override
  public List<PublicEventSuggestionResponse> suggest(PublicEventSuggestionRequest request) {
    String text = EventSearchCriteria.normalizeKeyword(request.getQ());
    int limit = request.getLimit();
    String key = cache.suggestionKey(text, limit);
    List<PublicEventSuggestionResponse> cached = cache.readSuggestions(key);
    if (cached != null) {
      return cached;
    }
    return cache.shareLoad("event_suggestion", key, () -> loadSuggestions(text, limit, key));
  }

  @Override
  public List<PublicEventSummaryResponse.City> cities() {
    return search.cities(MAX_CITIES, Instant.now()).items().stream()
        .map(
            doc ->
                new PublicEventSummaryResponse.City(
                    doc.getCityCode(), new LocalizedText(doc.getCityNameVi(), doc.getCityNameEn())))
        .toList();
  }

  @Override
  public PublicEventDetailResponse get(String slug) {
    String key = cache.detailKey(slug);
    PublicEventDetailResponse cached = cache.readDetail(key);
    if (cached != null) {
      return cached;
    }
    PublicEventDetailResponse detail =
        cache.shareLoad("event_detail", key, () -> loadDetail(slug, key));
    if (detail == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }
    return detail;
  }

  private List<PublicEventSuggestionResponse> loadSuggestions(String text, int limit, String key) {
    // Recheck after acquiring the key lock or timing out: another request may have filled Redis.
    List<PublicEventSuggestionResponse> cached = cache.readSuggestions(key);
    if (cached != null) {
      return cached;
    }
    EventSearchClient.Result result = search.suggest(text, limit, Instant.now());
    List<PublicEventSuggestionResponse> suggestions =
        result.items().stream().map(mapper::toSuggestion).toList();
    cache.storeSuggestions(key, suggestions);
    return suggestions;
  }

  private PageResponse<PublicEventSummaryResponse> loadPage(
      EventSearchCriteria criteria, String key) {
    // Recheck after acquiring the key lock or timing out: another request may have filled Redis.
    PageResponse<PublicEventSummaryResponse> cached = cache.readList(key);
    if (cached != null) {
      return cached;
    }
    Instant now = Instant.now();
    EventSearchClient.Result result =
        isFeaturedListing(criteria)
            ? searchInPinOrder(criteria, now)
            : search.search(criteria, now);
    List<PublicEventSummaryResponse> data =
        result.items().stream().map(doc -> mapper.toSummary(doc, now)).toList();
    PageResponse<PublicEventSummaryResponse> page =
        PageResponse.of(data, criteria.page(), criteria.pageSize(), result.total());
    cache.storeList(key, page);
    return page;
  }

  /** The home page strip: featured events without a keyword, which follow the admin's order. */
  private static boolean isFeaturedListing(EventSearchCriteria criteria) {
    return Boolean.TRUE.equals(criteria.featured())
        && (criteria.keyword() == null || criteria.keyword().isBlank());
  }

  /**
   * Featured events in the display order the admin set (catalog-service.md 2.8). Elasticsearch
   * still decides which pinned events are public; the pinned set is small, so every match is read
   * and ordered here before the requested page is cut. Events missing from {@code featured_events}
   * keep their search order after the ordered ones.
   */
  private EventSearchClient.Result searchInPinOrder(EventSearchCriteria criteria, Instant now) {
    Map<String, Integer> rank = new HashMap<>();
    List<FeaturedEvent> pins = featuredEvents.findAllByOrderByDisplayOrderAsc();
    for (int i = 0; i < pins.size(); i++) {
      rank.putIfAbsent(pins.get(i).getEventId().toString(), i);
    }
    List<EventSearchDocument> matches = new ArrayList<>();
    long total = 0;
    int batch = EventSearchCriteria.MAX_PAGE_SIZE;
    for (int page = 0; (page + 1) * batch <= EventSearchCriteria.MAX_RESULT_WINDOW; page++) {
      EventSearchClient.Result chunk = search.search(criteria.withPage(page, batch), now);
      total = chunk.total();
      matches.addAll(chunk.items());
      if (chunk.items().isEmpty() || matches.size() >= total) {
        break;
      }
    }
    // A stable sort keeps the search order among events that share a rank.
    matches.sort(
        Comparator.comparingInt(doc -> rank.getOrDefault(doc.getEventId(), Integer.MAX_VALUE)));
    int from = Math.min(criteria.offset(), matches.size());
    int to = Math.min(from + criteria.pageSize(), matches.size());
    return new EventSearchClient.Result(List.copyOf(matches.subList(from, to)), total);
  }

  private PublicEventDetailResponse loadDetail(String slug, String key) {
    PublicEventDetailResponse cached = cache.readDetail(key);
    if (cached != null) {
      return cached;
    }
    Optional<Event> found =
        observeMongo(
            "event.find",
            () -> events.findBySlugAndStatusInAndDeletedAtIsNull(slug, DETAIL_STATUSES));
    if (found.isEmpty()) {
      return null;
    }
    Event event = found.get();
    Observation parentObservation = observations.getCurrentObservation();
    CompletableFuture<Category> categoryFuture =
        event.getCategoryId() == null
            ? CompletableFuture.completedFuture(null)
            : CompletableFuture.supplyAsync(
                () ->
                    observeMongo(
                            "category.find",
                            parentObservation,
                            () -> categories.findById(event.getCategoryId()))
                        .orElse(null),
                DETAIL_QUERY_EXECUTOR);
    CompletableFuture<SeatMap> templateFuture =
        event.getSeatMapTemplateId() == null
            ? CompletableFuture.completedFuture(null)
            : CompletableFuture.supplyAsync(
                () ->
                    observeMongo(
                            "seat-map.find",
                            parentObservation,
                            () -> seatMaps.findById(event.getSeatMapTemplateId()))
                        .orElse(null),
                DETAIL_QUERY_EXECUTOR);
    List<EventSession> eventSessions =
        observeMongo(
            "session.find",
            parentObservation,
            () ->
                sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
                    event.getId()));
    Category category = categoryFuture.join();
    SeatMap template = templateFuture.join();
    PublicEventDetailResponse detail = mapper.toDetail(event, category, eventSessions, template);
    cache.storeDetail(key, detail);
    return detail;
  }

  private <T> T observeMongo(String operation, Supplier<T> action) {
    return observeMongo(operation, observations.getCurrentObservation(), action);
  }

  private <T> T observeMongo(String operation, Observation parentObservation, Supplier<T> action) {
    Observation observation =
        Observation.createNotStarted("catalog.mongodb." + operation, observations)
            .lowCardinalityKeyValue("db.system", "mongodb")
            .lowCardinalityKeyValue("db.operation", operation);
    if (parentObservation != null) {
      observation.parentObservation(parentObservation);
    }
    return observation.observe(action);
  }
}
