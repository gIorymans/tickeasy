package com.tickeasy.catalog.lifecycle;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.annotation.Id;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.LookupOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Closes the lifecycle once performances are over (catalog-service.md 3.1, {@code PUBLISHED -->
 * COMPLETED: Sự kiện kết thúc}). A session of a live event becomes {@code COMPLETED} when its
 * {@code endsAt} has passed; a published event becomes {@code COMPLETED} once every session that
 * was not cancelled has completed, i.e. after the last non-cancelled session (mốc D,
 * pricing-fee-business.md 4.1).
 *
 * <p>Sessions are completed before their event, and both updates are guarded on the previous
 * status, so overlapping runs or instances change each document once and a pass interrupted between
 * the two steps is finished by the next one. The event update is also guarded on the revision read,
 * so a session added concurrently keeps the event open.
 */
@Component
@RequiredArgsConstructor
@Slf4j
@ConditionalOnProperty(
    name = "tickeasy.catalog.event-completion.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class EventCompletionScheduler {
  private static final String SESSIONS = "sessions";

  private final MongoTemplate mongo;
  private final PublicEventCache publicCache;
  private final ApplicationEventPublisher eventPublisher;

  @Value("${tickeasy.catalog.event-completion.batch-size:200}")
  private int batchSize;

  /** Completes ended sessions and finished events, in bounded batches. */
  @Scheduled(
      initialDelayString = "${tickeasy.catalog.event-completion.initial-delay:20s}",
      fixedDelayString = "${tickeasy.catalog.event-completion.delay:1m}")
  public void completeEndedEvents() {
    try {
      Instant now = Instant.now();
      int sessionsCompleted = 0;
      int eventsCompleted = 0;
      for (Candidate candidate : findDue(now)) {
        try {
          Outcome outcome = complete(candidate, now);
          sessionsCompleted += outcome.sessions();
          eventsCompleted += outcome.eventCompleted() ? 1 : 0;
        } catch (RuntimeException exception) {
          // Other events still progress; this one is picked up again by the next run.
          log.warn("Completing event {} failed", candidate.id(), exception);
        }
      }
      if (sessionsCompleted > 0 || eventsCompleted > 0) {
        log.info(
            "Completed {} ended session(s) and {} finished event(s)",
            sessionsCompleted,
            eventsCompleted);
      }
    } catch (RuntimeException exception) {
      // The next run retries; a failed pass must not stop the scheduler.
      log.error("Completing ended events failed", exception);
    }
  }

  /**
   * Live events with a session that has ended but is still scheduled, or published events whose
   * non-cancelled sessions have all completed. Draft and rejected events are left alone: their
   * sessions stay editable until the organizer fixes the schedule and resubmits.
   */
  List<Candidate> findDue(Instant now) {
    Date nowDate = Date.from(now);
    LookupOperation sessions =
        LookupOperation.newLookup()
            .from("event_sessions")
            .localField("_id")
            .foreignField("eventId")
            .pipeline(
                Aggregation.match(
                    Criteria.where("deletedAt")
                        .is(null)
                        .and("status")
                        .ne(EventSessionStatus.CANCELLED.name())),
                Aggregation.project("status", "endsAt"))
            .as(SESSIONS);
    Criteria hasEndedSession =
        Criteria.where(SESSIONS)
            .elemMatch(
                Criteria.where("status")
                    .is(EventSessionStatus.SCHEDULED.name())
                    .and("endsAt")
                    .lte(nowDate));
    Criteria everySessionCompleted =
        Criteria.where("status")
            .is(EventStatus.PUBLISHED.name())
            .and(SESSIONS)
            .ne(List.of())
            .and(SESSIONS + ".status")
            .ne(EventSessionStatus.SCHEDULED.name());
    Aggregation aggregation =
        Aggregation.newAggregation(
            Aggregation.match(
                Criteria.where("status")
                    .in(EventStatus.APPROVED.name(), EventStatus.PUBLISHED.name())
                    .and("deletedAt")
                    .is(null)),
            sessions,
            Aggregation.match(new Criteria().orOperator(hasEndedSession, everySessionCompleted)),
            Aggregation.sort(Sort.by(Sort.Direction.ASC, "_id")),
            Aggregation.limit(batchSize),
            Aggregation.project("slug", "status", "revision", SESSIONS));
    return mongo.aggregate(aggregation, "events", Candidate.class).getMappedResults();
  }

  private Outcome complete(Candidate candidate, Instant now) {
    List<String> ended =
        candidate.sessions().stream()
            .filter(session -> session.status() == EventSessionStatus.SCHEDULED)
            .filter(session -> session.endsAt() != null && !session.endsAt().isAfter(now))
            .map(SessionView::id)
            .toList();
    int sessionsCompleted = ended.isEmpty() ? 0 : completeSessions(ended, now);
    boolean eventCompleted =
        candidate.status() == EventStatus.PUBLISHED && completeEventIfFinished(candidate, now);
    if (eventCompleted) {
      publicCache.evictDetail(candidate.slug());
      // Completed events leave the search index (ADR-0007: only APPROVED/PUBLISHED are indexed).
      eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(candidate.id()));
    } else if (sessionsCompleted > 0) {
      // The public detail shows each session's status.
      publicCache.evictDetail(candidate.slug());
    }
    return new Outcome(sessionsCompleted, eventCompleted);
  }

  private int completeSessions(List<String> sessionIds, Instant now) {
    Query query =
        Query.query(
            Criteria.where("_id")
                .in(sessionIds)
                .and("status")
                .is(EventSessionStatus.SCHEDULED)
                .and("deletedAt")
                .is(null));
    Update update = new Update().set("status", EventSessionStatus.COMPLETED).set("updatedAt", now);
    return (int) mongo.updateMulti(query, update, EventSession.class).getModifiedCount();
  }

  /**
   * Completes the event once no undeleted session is still scheduled. An event left with only
   * cancelled sessions is not "ended" by this job: the candidate query requires a non-cancelled
   * session.
   */
  private boolean completeEventIfFinished(Candidate candidate, Instant now) {
    boolean stillScheduled =
        mongo.exists(
            Query.query(
                Criteria.where("eventId")
                    .is(candidate.id())
                    .and("deletedAt")
                    .is(null)
                    .and("status")
                    .is(EventSessionStatus.SCHEDULED)),
            EventSession.class);
    if (stillScheduled) {
      return false;
    }
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(candidate.id())
                .and("status")
                .is(EventStatus.PUBLISHED)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(candidate.revision()));
    Update update =
        new Update().set("status", EventStatus.COMPLETED).set("updatedAt", now).inc("revision", 1L);
    return mongo.updateFirst(query, update, Event.class).getModifiedCount() > 0;
  }

  /** Projection of an event with its non-cancelled, undeleted sessions. */
  record Candidate(
      @Id UUID id, String slug, EventStatus status, Long revision, List<SessionView> sessions) {
    Candidate {
      sessions = sessions == null ? List.of() : sessions;
    }
  }

  /** The session fields the completion rule reads. */
  record SessionView(@Id String id, EventSessionStatus status, Instant endsAt) {}

  private record Outcome(int sessions, boolean eventCompleted) {}
}
