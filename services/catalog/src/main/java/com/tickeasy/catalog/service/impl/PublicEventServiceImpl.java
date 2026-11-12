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
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.PublicEventMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.search.EventSearchClient;
import com.tickeasy.catalog.search.EventSearchCriteria;
import com.tickeasy.catalog.service.PublicEventService;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/**
 * Public read path. Lists and suggestions come from the Elasticsearch projection of PUBLISHED
 * events; the detail comes from MongoDB behind a Redis read-through cache.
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

  private final EventSearchClient search;
  private final PublicEventCache cache;
  private final PublicEventMapper mapper;
  private final EventRepository events;
  private final EventSessionRepository sessions;
  private final CategoryRepository categories;
  private final SeatMapRepository seatMaps;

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
    Instant now = Instant.now();
    EventSearchClient.Result result = search.suggest(text, request.getLimit(), now);
    return result.items().stream().map(mapper::toSuggestion).toList();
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

  private PageResponse<PublicEventSummaryResponse> loadPage(
      EventSearchCriteria criteria, String key) {
    // Recheck after acquiring the key lock or timing out: another request may have filled Redis.
    PageResponse<PublicEventSummaryResponse> cached = cache.readList(key);
    if (cached != null) {
      return cached;
    }
    Instant now = Instant.now();
    EventSearchClient.Result result = search.search(criteria, now);
    List<PublicEventSummaryResponse> data =
        result.items().stream().map(doc -> mapper.toSummary(doc, now)).toList();
    PageResponse<PublicEventSummaryResponse> page =
        PageResponse.of(data, criteria.page(), criteria.pageSize(), result.total());
    cache.storeList(key, page);
    return page;
  }

  private PublicEventDetailResponse loadDetail(String slug, String key) {
    PublicEventDetailResponse cached = cache.readDetail(key);
    if (cached != null) {
      return cached;
    }
    Optional<Event> found = events.findBySlugAndStatusInAndDeletedAtIsNull(slug, DETAIL_STATUSES);
    if (found.isEmpty()) {
      return null;
    }
    Event event = found.get();
    Category category = null;
    if (event.getCategoryId() != null) {
      category = categories.findById(event.getCategoryId()).orElse(null);
    }
    List<EventSession> eventSessions =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId());
    SeatMap template = null;
    if (event.getSeatMapTemplateId() != null) {
      template = seatMaps.findById(event.getSeatMapTemplateId()).orElse(null);
    }
    PublicEventDetailResponse detail = mapper.toDetail(event, category, eventSessions, template);
    cache.storeDetail(key, detail);
    return detail;
  }
}
