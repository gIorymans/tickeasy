package com.tickeasy.catalog.lifecycle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.mongodb.client.result.UpdateResult;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.lifecycle.EventCompletionScheduler.Candidate;
import com.tickeasy.catalog.lifecycle.EventCompletionScheduler.SessionView;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.test.util.ReflectionTestUtils;

class EventCompletionSchedulerTest {

  private static final Instant PAST = Instant.now().minusSeconds(3600);
  private static final Instant FUTURE = Instant.now().plusSeconds(3600);

  private MongoTemplate mongo;
  private PublicEventCache publicCache;
  private ApplicationEventPublisher eventPublisher;
  private EventCompletionScheduler scheduler;

  @BeforeEach
  void setUp() {
    mongo = mock(MongoTemplate.class);
    publicCache = mock(PublicEventCache.class);
    eventPublisher = mock(ApplicationEventPublisher.class);
    scheduler = new EventCompletionScheduler(mongo, publicCache, eventPublisher);
    ReflectionTestUtils.setField(scheduler, "batchSize", 200);
    when(mongo.updateMulti(any(Query.class), any(Update.class), eq(EventSession.class)))
        .thenReturn(UpdateResult.acknowledged(1, 1L, null));
    when(mongo.updateFirst(any(Query.class), any(Update.class), eq(Event.class)))
        .thenReturn(UpdateResult.acknowledged(1, 1L, null));
  }

  private void givenCandidates(Candidate... candidates) {
    when(mongo.aggregate(any(Aggregation.class), eq("events"), eq(Candidate.class)))
        .thenReturn(new AggregationResults<>(List.of(candidates), new Document()));
  }

  private static Candidate candidate(EventStatus status, SessionView... sessions) {
    UUID id = UUID.randomUUID();
    return new Candidate(id, "slug-" + id, status, 7L, List.of(sessions));
  }

  private static SessionView session(EventSessionStatus status, Instant endsAt) {
    return new SessionView(UUID.randomUUID().toString(), status, endsAt);
  }

  private Document captureEventUpdateQuery() {
    ArgumentCaptor<Query> query = ArgumentCaptor.forClass(Query.class);
    verify(mongo).updateFirst(query.capture(), any(Update.class), eq(Event.class));
    return query.getValue().getQueryObject();
  }

  @Test
  @DisplayName("completes an ended session and its published event, then evicts and resyncs")
  void completesEndedSessionAndEvent() {
    SessionView ended = session(EventSessionStatus.SCHEDULED, PAST);
    Candidate event = candidate(EventStatus.PUBLISHED, ended);
    givenCandidates(event);
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(false);

    scheduler.completeEndedEvents();

    ArgumentCaptor<Query> sessionQuery = ArgumentCaptor.forClass(Query.class);
    ArgumentCaptor<Update> sessionUpdate = ArgumentCaptor.forClass(Update.class);
    verify(mongo)
        .updateMulti(sessionQuery.capture(), sessionUpdate.capture(), eq(EventSession.class));
    Document sessionFilter = sessionQuery.getValue().getQueryObject();
    assertThat(sessionFilter.get("_id", Document.class).get("$in")).isEqualTo(List.of(ended.id()));
    assertThat(sessionFilter.get("status")).isEqualTo(EventSessionStatus.SCHEDULED);
    assertThat(sessionUpdate.getValue().getUpdateObject().get("$set", Document.class))
        .containsEntry("status", EventSessionStatus.COMPLETED);

    Document eventFilter = captureEventUpdateQuery();
    assertThat(eventFilter.get("_id")).isEqualTo(event.id());
    assertThat(eventFilter.get("status")).isEqualTo(EventStatus.PUBLISHED);
    assertThat(eventFilter.get("revision")).isEqualTo(7L);
    verify(publicCache).evictDetail(event.slug());
    ArgumentCaptor<EventSearchSyncRequestedEvent> sync =
        ArgumentCaptor.forClass(EventSearchSyncRequestedEvent.class);
    verify(eventPublisher).publishEvent(sync.capture());
    assertThat(sync.getValue().eventIds()).containsExactly(event.id());
  }

  @Test
  @DisplayName("event update sets COMPLETED, updatedAt and bumps revision")
  void eventUpdateBumpsRevision() {
    givenCandidates(candidate(EventStatus.PUBLISHED, session(EventSessionStatus.SCHEDULED, PAST)));
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(false);

    scheduler.completeEndedEvents();

    ArgumentCaptor<Update> update = ArgumentCaptor.forClass(Update.class);
    verify(mongo).updateFirst(any(Query.class), update.capture(), eq(Event.class));
    Document object = update.getValue().getUpdateObject();
    assertThat(object.get("$set", Document.class))
        .containsEntry("status", EventStatus.COMPLETED)
        .containsKey("updatedAt");
    assertThat(object.get("$inc", Document.class)).containsEntry("revision", 1L);
  }

  @Test
  @DisplayName("keeps the event published while a later session is still scheduled")
  void keepsEventOpenWithLaterSession() {
    Candidate event =
        candidate(
            EventStatus.PUBLISHED,
            session(EventSessionStatus.SCHEDULED, PAST),
            session(EventSessionStatus.SCHEDULED, FUTURE));
    givenCandidates(event);
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(true);

    scheduler.completeEndedEvents();

    ArgumentCaptor<Query> sessionQuery = ArgumentCaptor.forClass(Query.class);
    verify(mongo).updateMulti(sessionQuery.capture(), any(Update.class), eq(EventSession.class));
    assertThat(sessionQuery.getValue().getQueryObject().get("_id", Document.class).get("$in"))
        .isEqualTo(List.of(event.sessions().getFirst().id()));
    verify(mongo, never()).updateFirst(any(Query.class), any(Update.class), eq(Event.class));
    verify(publicCache).evictDetail(event.slug());
    verifyNoInteractions(eventPublisher);
  }

  @Test
  @DisplayName("completes sessions of an approved event but never the approved event itself")
  void approvedEventOnlyCompletesSessions() {
    Candidate event = candidate(EventStatus.APPROVED, session(EventSessionStatus.SCHEDULED, PAST));
    givenCandidates(event);

    scheduler.completeEndedEvents();

    verify(mongo).updateMulti(any(Query.class), any(Update.class), eq(EventSession.class));
    verify(mongo, never()).exists(any(Query.class), eq(EventSession.class));
    verify(mongo, never()).updateFirst(any(Query.class), any(Update.class), eq(Event.class));
    verify(publicCache).evictDetail(event.slug());
    verifyNoInteractions(eventPublisher);
  }

  @Test
  @DisplayName("finishes an event whose sessions were completed by an interrupted earlier pass")
  void completesEventAfterInterruptedPass() {
    Candidate event =
        candidate(
            EventStatus.PUBLISHED,
            session(EventSessionStatus.COMPLETED, PAST),
            session(EventSessionStatus.COMPLETED, PAST));
    givenCandidates(event);
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(false);

    scheduler.completeEndedEvents();

    verify(mongo, never()).updateMulti(any(Query.class), any(Update.class), any(Class.class));
    verify(mongo).updateFirst(any(Query.class), any(Update.class), eq(Event.class));
    verify(publicCache).evictDetail(event.slug());
    verify(eventPublisher).publishEvent(any(EventSearchSyncRequestedEvent.class));
  }

  @Test
  @DisplayName("a lost race on the event (status or revision changed) neither evicts nor resyncs")
  void lostEventRaceChangesNothing() {
    Candidate event = candidate(EventStatus.PUBLISHED, session(EventSessionStatus.COMPLETED, PAST));
    givenCandidates(event);
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(false);
    when(mongo.updateFirst(any(Query.class), any(Update.class), eq(Event.class)))
        .thenReturn(UpdateResult.acknowledged(0, 0L, null));

    scheduler.completeEndedEvents();

    verifyNoInteractions(publicCache, eventPublisher);
  }

  @Test
  @DisplayName("sessions already completed or cancelled by another instance cause no eviction")
  void concurrentSessionUpdateChangesNothing() {
    Candidate event = candidate(EventStatus.APPROVED, session(EventSessionStatus.SCHEDULED, PAST));
    givenCandidates(event);
    when(mongo.updateMulti(any(Query.class), any(Update.class), eq(EventSession.class)))
        .thenReturn(UpdateResult.acknowledged(0, 0L, null));

    scheduler.completeEndedEvents();

    verifyNoInteractions(publicCache, eventPublisher);
  }

  @Test
  @DisplayName("a failing event does not stop the others in the same pass")
  void failureIsIsolatedPerEvent() {
    Candidate failing =
        candidate(EventStatus.PUBLISHED, session(EventSessionStatus.SCHEDULED, PAST));
    Candidate healthy =
        candidate(EventStatus.PUBLISHED, session(EventSessionStatus.COMPLETED, PAST));
    givenCandidates(failing, healthy);
    when(mongo.updateMulti(any(Query.class), any(Update.class), eq(EventSession.class)))
        .thenThrow(new IllegalStateException("mongo down"));
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(false);

    assertThatCode(() -> scheduler.completeEndedEvents()).doesNotThrowAnyException();

    verify(mongo, times(1)).updateFirst(any(Query.class), any(Update.class), eq(Event.class));
    verify(publicCache).evictDetail(healthy.slug());
    verify(publicCache, never()).evictDetail(failing.slug());
  }

  @Test
  @DisplayName("a failing candidate query is logged and does not escape the scheduler")
  void queryFailureIsSwallowed() {
    when(mongo.aggregate(any(Aggregation.class), anyString(), eq(Candidate.class)))
        .thenThrow(new IllegalStateException("mongo down"));

    assertThatCode(() -> scheduler.completeEndedEvents()).doesNotThrowAnyException();

    verifyNoInteractions(publicCache, eventPublisher);
  }

  @Test
  @DisplayName("a session that has not ended yet is never completed")
  void futureSessionIsNotCompleted() {
    givenCandidates(
        candidate(
            EventStatus.PUBLISHED,
            session(EventSessionStatus.SCHEDULED, FUTURE),
            session(EventSessionStatus.SCHEDULED, null)));
    when(mongo.exists(any(Query.class), eq(EventSession.class))).thenReturn(true);

    scheduler.completeEndedEvents();

    verify(mongo, never()).updateMulti(any(Query.class), any(Update.class), any(Class.class));
    verify(mongo, never()).updateFirst(any(Query.class), any(Update.class), eq(Event.class));
    verifyNoInteractions(publicCache, eventPublisher);
  }

  @Test
  @DisplayName("candidate query covers live events, skips cancelled sessions and is bounded")
  void candidateQueryShape() {
    ReflectionTestUtils.setField(scheduler, "batchSize", 50);
    givenCandidates();
    Instant now = Instant.parse("2026-12-07T16:00:00Z");

    scheduler.findDue(now);

    ArgumentCaptor<Aggregation> aggregation = ArgumentCaptor.forClass(Aggregation.class);
    verify(mongo).aggregate(aggregation.capture(), eq("events"), eq(Candidate.class));
    List<Document> stages = aggregation.getValue().toPipeline(Aggregation.DEFAULT_CONTEXT);
    String pipeline = stages.toString();
    Document first = stages.getFirst().get("$match", Document.class);
    assertThat(first.get("status", Document.class).get("$in"))
        .isEqualTo(List.of("APPROVED", "PUBLISHED"));
    assertThat(first).containsEntry("deletedAt", null);
    Document lookup = stages.get(1).get("$lookup", Document.class);
    assertThat(lookup)
        .containsEntry("from", "event_sessions")
        .containsEntry("localField", "_id")
        .containsEntry("foreignField", "eventId")
        .containsEntry("as", "sessions");
    assertThat(lookup.toString()).contains("$ne=CANCELLED");
    assertThat(pipeline)
        .contains("$elemMatch")
        .contains("$lte=" + java.util.Date.from(now))
        .contains("sessions.status=Document{{$ne=SCHEDULED}}")
        .contains("$limit=50");
  }
}
