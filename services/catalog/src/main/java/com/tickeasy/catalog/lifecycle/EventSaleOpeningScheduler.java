package com.tickeasy.catalog.lifecycle;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Opens sales: moves approved events to {@code PUBLISHED} once {@code saleStartAt} has passed
 * (catalog-service.md 3.1, {@code APPROVED --> PUBLISHED: Mở bán}). Booking already sells approved
 * events inside the sale window; this keeps the lifecycle status, the organizer workspace and
 * featured-event pinning in step with it. Each update is guarded on the approved status, so
 * overlapping runs or instances publish an event once.
 */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(
    name = "tickeasy.catalog.sale-opening.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class EventSaleOpeningScheduler {
  private final MongoTemplate mongo;
  private final PublicEventCache publicCache;
  private final ApplicationEventPublisher eventPublisher;

  @Value("${tickeasy.catalog.sale-opening.batch-size:200}")
  private int batchSize;

  /** Publishes every approved event whose sale has started, in bounded batches. */
  @Scheduled(
      initialDelayString = "${tickeasy.catalog.sale-opening.initial-delay:10s}",
      fixedDelayString = "${tickeasy.catalog.sale-opening.delay:15s}")
  public void openDueSales() {
    try {
      Instant now = Instant.now();
      List<Event> due = findDue(now);
      int opened = 0;
      for (Event event : due) {
        if (publish(event, now)) {
          opened++;
        }
      }
      if (opened > 0) {
        log.info("Opened sales for {} event(s)", opened);
      }
    } catch (RuntimeException exception) {
      // The next run retries; a failed pass must not stop the scheduler.
      log.error("Opening due event sales failed", exception);
    }
  }

  private List<Event> findDue(Instant now) {
    Query query =
        Query.query(
                Criteria.where("status")
                    .is(EventStatus.APPROVED)
                    .and("deletedAt")
                    .is(null)
                    .and("saleStartAt")
                    .lte(now))
            .with(Sort.by(Sort.Direction.ASC, "saleStartAt"))
            .limit(batchSize);
    query.fields().include("_id", "slug");
    return mongo.find(query, Event.class);
  }

  private boolean publish(Event event, Instant now) {
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(event.getId())
                .and("status")
                .is(EventStatus.APPROVED)
                .and("deletedAt")
                .is(null));
    Update update =
        new Update().set("status", EventStatus.PUBLISHED).set("updatedAt", now).inc("revision", 1L);
    boolean changed = mongo.updateFirst(query, update, Event.class).getModifiedCount() > 0;
    if (changed) {
      publicCache.evictDetail(event.getSlug());
      eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(event.getId()));
    }
    return changed;
  }
}
