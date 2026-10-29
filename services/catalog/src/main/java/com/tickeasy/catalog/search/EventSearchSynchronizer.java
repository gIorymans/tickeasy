package com.tickeasy.catalog.search;

import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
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
  private final MongoTemplate mongo;
  private final ElasticsearchOperations elasticsearch;
  private final CatalogSearchProperties properties;

  /**
   * Rebuilds published projections in bounded batches and removes obsolete entries. Failed passes
   * are logged and retried on the next schedule; source writes are unaffected.
   */
  @Scheduled(
      initialDelayString = "${tickeasy.catalog.search.initial-delay:10s}",
      fixedDelayString = "${tickeasy.catalog.search.sync-delay:30s}")
  public void synchronize() {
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
            Criteria.where("status").is(Event.Status.PUBLISHED).and("deletedAt").is(null);
        if (lastId != null) {
          criteria = criteria.and("_id").gt(lastId);
        }
        List<Event> batch =
            mongo.find(
                Query.query(criteria).with(Sort.by("_id")).limit(properties.getBatchSize()),
                Event.class);
        if (batch.isEmpty()) {
          break;
        }
        List<UUID> eventIds = batch.stream().map(Event::getId).toList();
        Map<UUID, List<EventSession>> sessions =
            mongo
                .find(
                    Query.query(
                        Criteria.where("eventId")
                            .in(eventIds)
                            .and("status")
                            .ne(EventSession.Status.CANCELLED)),
                    EventSession.class)
                .stream()
                .collect(Collectors.groupingBy(EventSession::getEventId));
        elasticsearch.save(
            batch.stream()
                .map(event -> project(event, sessions.getOrDefault(event.getId(), List.of())))
                .toList());
        lastId = batch.getLast().getId();
      }
      removeObsoleteEntries();
    } catch (RuntimeException exception) {
      log.error("Catalog search synchronization failed; the next pass will retry", exception);
    }
  }

  private EventSearchDocument project(Event event, List<EventSession> sessions) {
    String cityCode =
        event.getVenue() == null || event.getVenue().getCity() == null
            ? null
            : event.getVenue().getCity().getCode();
    return EventSearchDocument.builder()
        .id(event.getId().toString())
        .eventId(event.getId().toString())
        .slug(event.getSlug())
        .categoryId(event.getCategoryId() == null ? null : event.getCategoryId().toHexString())
        .cityCode(cityCode)
        .nameVi(event.getName() == null ? null : event.getName().getVi())
        .nameEn(event.getName() == null ? null : event.getName().getEn())
        .bannerUrl(event.getBannerUrl())
        .minPrice(event.getMinPrice())
        .maxPrice(event.getMaxPrice())
        .salePaused(event.isSalePaused())
        .featured(event.isFeatured())
        .sessionStartsAt(
            sessions.stream()
                .map(EventSession::getStartsAt)
                .filter(java.util.Objects::nonNull)
                .sorted()
                .toList())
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
        boolean published =
            isUuid(id)
                && mongo.exists(
                    Query.query(
                        Criteria.where("_id")
                            .is(UUID.fromString(id))
                            .and("deletedAt")
                            .is(null)
                            .and("status")
                            .is(Event.Status.PUBLISHED)),
                    Event.class);
        if (!published) {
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
