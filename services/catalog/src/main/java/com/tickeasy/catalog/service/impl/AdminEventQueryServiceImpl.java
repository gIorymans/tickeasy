package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.AdminEventQueryService;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

/** MongoDB queries behind the platform admin list of published events. */
@Service
@RequiredArgsConstructor
public class AdminEventQueryServiceImpl implements AdminEventQueryService {

  static final String ON_SALE = "ON_SALE";
  static final String SALE_PAUSED = "SALE_PAUSED";
  static final String UPCOMING = "UPCOMING";
  private static final String CURRENCY_VND = "VND";

  private final MongoTemplate mongoTemplate;
  private final EventSessionRepository eventSessionRepository;
  private final CategoryRepository categoryRepository;
  private final LocalizedTextMapper localizedTextMapper;

  @Override
  public PageResponse<AdminEventSummaryResponse> listPublished(AdminEventListQuery query) {
    boolean upcoming = UPCOMING.equals(query.getSaleState());
    Criteria criteria = Criteria.where("deletedAt").is(null);
    if (upcoming) {
      // Approved events stay APPROVED until EventSaleOpeningScheduler publishes them at
      // saleStartAt, whether or not their sales were paused meanwhile.
      criteria.and("status").is(EventStatus.APPROVED);
    } else {
      // A paused event keeps PUBLISHED as its lifecycle status (catalog-service 2.5), so the sale
      // state is the pause flag on top of it.
      criteria
          .and("status")
          .is(EventStatus.PUBLISHED)
          .and("isSalePaused")
          .is(SALE_PAUSED.equals(query.getSaleState()));
    }
    if (query.getOrgId() != null && !query.getOrgId().isBlank()) {
      criteria.and("orgId").is(UUID.fromString(query.getOrgId()));
    }
    String keyword = query.getQ() == null ? "" : query.getQ().trim();
    if (!keyword.isEmpty()) {
      Pattern pattern = Pattern.compile(Pattern.quote(keyword), Pattern.CASE_INSENSITIVE);
      criteria.orOperator(
          Criteria.where("name.vi").regex(pattern),
          Criteria.where("name.en").regex(pattern),
          Criteria.where("slug").regex(pattern));
    }

    int page = Math.max(0, query.getPage());
    int size = query.getSize();
    // Upcoming events: the sale opening soonest first; published ones: the sale closing soonest.
    Sort sort =
        Sort.by(Sort.Order.asc(upcoming ? "saleStartAt" : "saleEndAt"), Sort.Order.asc("_id"));
    List<Event> events =
        mongoTemplate.find(
            Query.query(criteria).with(PageRequest.of(page, size, sort)), Event.class);
    long total = mongoTemplate.count(Query.query(criteria), Event.class);

    Map<UUID, List<EventSession>> sessionsByEvent =
        events.isEmpty()
            ? Map.of()
            : eventSessionRepository
                .findByEventIdIn(events.stream().map(Event::getId).toList())
                .stream()
                .filter(session -> session.getDeletedAt() == null)
                .collect(Collectors.groupingBy(EventSession::getEventId));
    Map<ObjectId, Category> categories = loadCategories(events);
    Instant now = Instant.now();

    List<AdminEventSummaryResponse> content =
        events.stream()
            .map(
                event ->
                    toSummary(
                        event,
                        sessionsByEvent.getOrDefault(event.getId(), List.of()),
                        categories.get(event.getCategoryId()),
                        now))
            .toList();
    return PageResponse.of(content, page, size, total);
  }

  private Map<ObjectId, Category> loadCategories(List<Event> events) {
    List<ObjectId> ids =
        events.stream().map(Event::getCategoryId).filter(Objects::nonNull).distinct().toList();
    if (ids.isEmpty()) {
      return Map.of();
    }
    return categoryRepository.findAllById(ids).stream()
        .collect(Collectors.toMap(Category::getId, Function.identity()));
  }

  private static String saleStateOf(Event event) {
    if (event.getStatus() == EventStatus.APPROVED) {
      return UPCOMING;
    }
    return event.isSalePaused() ? SALE_PAUSED : ON_SALE;
  }

  private AdminEventSummaryResponse toSummary(
      Event event, List<EventSession> sessions, Category category, Instant now) {
    List<EventSession> upcoming =
        sessions.stream()
            .filter(session -> session.getStatus() == EventSessionStatus.SCHEDULED)
            .filter(session -> session.getEndsAt() != null && session.getEndsAt().isAfter(now))
            .sorted(Comparator.comparing(EventSession::getStartsAt))
            .toList();
    Event.Venue venue = event.getVenue();
    return new AdminEventSummaryResponse(
        event.getId(),
        event.getSlug(),
        event.getOrgId(),
        localizedTextMapper.toResponse(event.getName()),
        category == null ? null : localizedTextMapper.toResponse(category.getName()),
        venue == null ? null : localizedTextMapper.toResponse(venue.getName()),
        venue == null || venue.getCity() == null
            ? null
            : localizedTextMapper.toResponse(venue.getCity().getName()),
        event.getBannerUrl(),
        saleStateOf(event),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.isSalePaused() ? event.getPausedAt() : null,
        event.isSalePaused() ? event.getPauseReason() : null,
        event.isFeatured(),
        event.getMinPrice(),
        event.getMaxPrice(),
        CURRENCY_VND,
        event.getFeeRateBp(),
        event.getFirstApprovedAt(),
        upcoming.isEmpty() ? null : upcoming.get(0).getStartsAt(),
        upcoming.size(),
        sessions.size());
  }
}
