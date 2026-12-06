package com.tickeasy.catalog.search;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.bson.types.ObjectId;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.IndexOperations;
import org.springframework.data.elasticsearch.core.query.StringQuery;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Reconciles the public index without requiring MongoDB replica-set change streams. */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(
    name = "tickeasy.catalog.search.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class EventSearchSynchronizer {

  public static final Set<EventStatus> SEARCHABLE_STATUSES =
      Set.of(EventStatus.APPROVED, EventStatus.PUBLISHED);

  private final MongoTemplate mongo;
  private final ElasticsearchOperations elasticsearch;
  private final CatalogSearchProperties properties;

  /**
   * Rebuilds published projections in bounded batches and removes obsolete entries. Failed passes
   * are logged and retried on the next schedule; source writes are unaffected.
   */
  @Scheduled(
      initialDelayString = "${tickeasy.catalog.search.initial-delay:10s}",
      fixedDelayString = "${tickeasy.catalog.search.sync-delay:5m}")
  public void synchronize() {
    if (!properties.isPeriodicSyncEnabled()) {
      return;
    }
    try {
      if (properties.getBatchSize() < 1 || properties.getBatchSize() > 1000) {
        throw new IllegalArgumentException("Catalog search batch size must be between 1 and 1000");
      }
      IndexOperations index = elasticsearch.indexOps(EventSearchDocument.class);
      if (!index.exists()) {
        index.createWithMapping();
      }
      UUID lastId = null;
      while (true) {
        Criteria criteria =
            Criteria.where("status").in(SEARCHABLE_STATUSES).and("deletedAt").is(null);
        if (lastId != null) {
          criteria = criteria.and("_id").gt(lastId);
        }
        Query batchQuery = Query.query(criteria);
        batchQuery.with(Sort.by("_id"));
        batchQuery.limit(properties.getBatchSize());
        List<Event> batch = mongo.find(batchQuery, Event.class);
        if (batch.isEmpty()) {
          break;
        }
        List<UUID> eventIds = batch.stream().map(Event::getId).toList();
        Criteria sessionCriteria = Criteria.where("eventId").in(eventIds);
        sessionCriteria.and("status").ne(EventSessionStatus.CANCELLED);
        sessionCriteria.and("deletedAt").is(null);
        List<EventSession> batchSessions =
            mongo.find(Query.query(sessionCriteria), EventSession.class);
        Map<UUID, List<EventSession>> sessions =
            batchSessions.stream().collect(Collectors.groupingBy(EventSession::getEventId));
        Map<ObjectId, Category> categories = categories(batch);
        Instant now = Instant.now();
        List<EventSearchDocument> documents = new ArrayList<>();
        for (Event event : batch) {
          List<EventSession> eventSessions = sessions.getOrDefault(event.getId(), List.of());
          Category category = categories.get(event.getCategoryId());
          EventSearchDocument document = project(event, eventSessions, category, now);
          documents.add(document);
        }
        elasticsearch.save(documents);
        lastId = batch.getLast().getId();
      }
      removeObsoleteEntries();
    } catch (RuntimeException exception) {
      log.error("Catalog search synchronization failed; the next pass will retry", exception);
    }
  }

  /**
   * Synchronizes a single event projection by ID, or deletes it if missing, deleted, or no longer
   * searchable. Failures are logged at WARN so source writes are unaffected; periodic
   * reconciliation will catch up.
   */
  public void synchronizeEvent(UUID eventId) {
    if (eventId == null) {
      return;
    }
    try {
      Event event = mongo.findById(eventId, Event.class);
      if (event == null) {
        elasticsearch.delete(eventId.toString(), EventSearchDocument.class);
        return;
      }
      synchronizeEventInternal(event);
    } catch (RuntimeException exception) {
      log.warn(
          "Immediate catalog search sync failed for event {}; periodic reconciliation will retry",
          eventId,
          exception);
    }
  }

  /**
   * Synchronizes a single event projection immediately or deletes it if no longer searchable.
   * Failures are logged at WARN so source writes are unaffected.
   */
  public void synchronizeEvent(Event event) {
    if (event == null || event.getId() == null) {
      return;
    }
    try {
      synchronizeEventInternal(event);
    } catch (RuntimeException exception) {
      log.warn(
          "Immediate catalog search sync failed for event {}; periodic reconciliation will retry",
          event.getId(),
          exception);
    }
  }

  private void synchronizeEventInternal(Event event) {
    String docId = event.getId().toString();
    if (event.getDeletedAt() != null || !SEARCHABLE_STATUSES.contains(event.getStatus())) {
      elasticsearch.delete(docId, EventSearchDocument.class);
      return;
    }

    Criteria sessionCriteria =
        Criteria.where("eventId")
            .is(event.getId())
            .and("status")
            .ne(EventSessionStatus.CANCELLED)
            .and("deletedAt")
            .is(null);
    List<EventSession> eventSessions = mongo.find(Query.query(sessionCriteria), EventSession.class);

    Category category = null;
    if (event.getCategoryId() != null) {
      category = mongo.findById(event.getCategoryId(), Category.class);
    }

    EventSearchDocument document = project(event, eventSessions, category, Instant.now());
    elasticsearch.save(document);
  }

  private Map<ObjectId, Category> categories(List<Event> events) {
    List<ObjectId> ids =
        events.stream().map(Event::getCategoryId).filter(Objects::nonNull).distinct().toList();
    if (ids.isEmpty()) {
      return Map.of();
    }
    Query query = Query.query(Criteria.where("_id").in(ids));
    List<Category> categories = mongo.find(query, Category.class);
    return categories.stream().collect(Collectors.toMap(Category::getId, Function.identity()));
  }

  private EventSearchDocument project(
      Event event, List<EventSession> sessions, Category category, Instant now) {
    Event.City city = event.getVenue() == null ? null : event.getVenue().getCity();
    LocalizedText venue =
        LocalizedTextMapper.withFallback(
            event.getVenue() == null ? null : event.getVenue().getName());
    LocalizedText eventName = LocalizedTextMapper.withFallback(event.getName());
    List<Instant> starts =
        sessions.stream().map(EventSession::getStartsAt).filter(Objects::nonNull).sorted().toList();
    Instant nextSessionStartsAt =
        starts.stream().filter(start -> !start.isBefore(now)).findFirst().orElse(null);
    return EventSearchDocument.builder()
        .id(event.getId().toString())
        .eventId(event.getId().toString())
        .slug(event.getSlug())
        .categoryId(event.getCategoryId() == null ? null : event.getCategoryId().toHexString())
        .categorySlug(category == null ? null : category.getSlug())
        .categoryNameVi(
            category == null || category.getName() == null ? null : category.getName().getVi())
        .categoryNameEn(
            category == null || category.getName() == null ? null : category.getName().getEn())
        .cityCode(city == null ? null : city.getCode())
        .cityNameVi(city == null || city.getName() == null ? null : city.getName().getVi())
        .cityNameEn(city == null || city.getName() == null ? null : city.getName().getEn())
        // A missing translation indexes the original, so searching in either UI language finds it.
        .nameVi(eventName == null ? null : eventName.vi())
        .nameEn(eventName == null ? null : eventName.en())
        .venueNameVi(venue == null ? null : venue.vi())
        .venueNameEn(venue == null ? null : venue.en())
        .bannerUrl(event.getBannerUrl())
        .minPrice(event.getMinPrice())
        .maxPrice(event.getMaxPrice())
        .salePaused(event.isSalePaused())
        .featured(event.isFeatured())
        .sessionStartsAt(starts)
        .nextSessionStartsAt(nextSessionStartsAt)
        .updatedAt(event.getUpdatedAt())
        .build();
  }

  private void removeObsoleteEntries() {
    StringQuery query = new StringQuery("{\"match_all\":{}}");
    query.setPageable(PageRequest.of(0, properties.getBatchSize()));
    // A scroll snapshot avoids skipping entries when documents are deleted during iteration.
    try (var hits = elasticsearch.searchForStream(query, EventSearchDocument.class)) {
      while (hits.hasNext()) {
        String id = hits.next().getId();
        boolean searchable = false;
        if (isUuid(id)) {
          Criteria criteria = Criteria.where("_id").is(UUID.fromString(id));
          criteria.and("deletedAt").is(null);
          criteria.and("status").in(SEARCHABLE_STATUSES);
          Query sourceQuery = Query.query(criteria);
          searchable = mongo.exists(sourceQuery, Event.class);
        }
        if (!searchable) {
          elasticsearch.delete(id, EventSearchDocument.class);
        }
      }
    }
  }

  private boolean isUuid(String value) {
    try {
      return UUID.fromString(value).toString().equalsIgnoreCase(value);
    } catch (IllegalArgumentException exception) {
      return false;
    }
  }
}
