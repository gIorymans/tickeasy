package com.tickeasy.ticketing.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.google.protobuf.Timestamp;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.EventSessionSummary;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import com.tickeasy.common.grpc.catalog.LocalizedText;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import io.grpc.Status;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CatalogSessionAdapterTest {

  private static final UUID ORG_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  private static final UUID EVENT_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  private static final UUID SESSION_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");

  private GetSessionResponse sessionResponse;
  private ListCheckinEventsResponse eventsResponse;
  private ListSessionsByEventResponse sessionsByEventResponse;
  private boolean listEventsCalled;
  private Status failWith;
  private CatalogSessionAdapter adapter;

  @BeforeEach
  void setUp() {
    sessionResponse = GetSessionResponse.getDefaultInstance();
    eventsResponse = ListCheckinEventsResponse.getDefaultInstance();
    sessionsByEventResponse = ListSessionsByEventResponse.getDefaultInstance();
    listEventsCalled = false;
    failWith = null;
    InMemoryUnaryChannel channel = new InMemoryUnaryChannel(this::dispatch);
    adapter = new CatalogSessionAdapter(channel, 3000L);
  }

  private Object dispatch(String fullMethodName, Object request) {
    if (fullMethodName.equals(EventSessionGrpc.getListCheckinEventsMethod().getFullMethodName())) {
      listEventsCalled = true;
    }
    if (failWith != null) {
      throw failWith.asRuntimeException();
    }
    if (fullMethodName.equals(EventSessionGrpc.getGetSessionMethod().getFullMethodName())) {
      return sessionResponse;
    }
    if (fullMethodName.equals(EventSessionGrpc.getListCheckinEventsMethod().getFullMethodName())) {
      return eventsResponse;
    }
    if (fullMethodName.equals(
        EventSessionGrpc.getListSessionsByEventMethod().getFullMethodName())) {
      return sessionsByEventResponse;
    }
    throw Status.UNIMPLEMENTED.withDescription(fullMethodName).asRuntimeException();
  }

  @Test
  void getSessionMapsOrganizationIdAndScheduleTimes() {
    Instant t = Instant.parse("2026-12-20T10:00:00Z");
    sessionResponse =
        GetSessionResponse.newBuilder()
            .setSessionId(SESSION_ID.toString())
            .setEventId(EVENT_ID.toString())
            .setOrganizationId(ORG_ID.toString())
            .setStatus("SCHEDULED")
            .setStartsAt(ts(t))
            .setEndsAt(ts(t.plusSeconds(7200)))
            .setCheckinOpensAt(ts(t.minusSeconds(3600)))
            .setCheckinClosesAt(ts(t.plusSeconds(3600)))
            .build();

    SessionSchedule schedule = adapter.getSession(SESSION_ID);

    assertThat(schedule.eventId()).isEqualTo(EVENT_ID);
    assertThat(schedule.organizationId()).isEqualTo(ORG_ID);
    assertThat(schedule.status()).isEqualTo("SCHEDULED");
  }

  @Test
  void listCheckinEventsSkipsGrpcCallWhenInputsAreEmptyAndMapsResults() {
    assertThat(adapter.listCheckinEvents(List.of(), List.of())).isEmpty();
    assertThat(listEventsCalled).isFalse();

    eventsResponse =
        ListCheckinEventsResponse.newBuilder()
            .addEvents(
                CheckinEventSummary.newBuilder()
                    .setEventId(EVENT_ID.toString())
                    .setOrganizationId(ORG_ID.toString())
                    .setSlug("concert")
                    .setStatus("PUBLISHED")
                    .setName(LocalizedText.newBuilder().setVi("Hoa nhac").setEn("Concert"))
                    .build())
            .build();

    List<CheckinEventSummaryInfo> events = adapter.listCheckinEvents(List.of(ORG_ID), List.of());

    assertThat(events).hasSize(1);
    assertThat(events.get(0).eventId()).isEqualTo(EVENT_ID);
    assertThat(events.get(0).name().vi()).isEqualTo("Hoa nhac");
  }

  @Test
  void findSessionsByEventReturnsEmptyOnNotFoundAndMapsSessionsOtherwise() {
    failWith = Status.NOT_FOUND.withDescription("missing event");
    assertThat(adapter.findSessionsByEvent(EVENT_ID)).isEmpty();

    failWith = null;
    Instant t = Instant.parse("2026-12-20T10:00:00Z");
    sessionsByEventResponse =
        ListSessionsByEventResponse.newBuilder()
            .setEventId(EVENT_ID.toString())
            .setOrganizationId(ORG_ID.toString())
            .addSessions(
                EventSessionSummary.newBuilder()
                    .setSessionId(SESSION_ID.toString())
                    .setSessionNo(1)
                    .setStatus("SCHEDULED")
                    .setStartsAt(ts(t))
                    .setEndsAt(ts(t.plusSeconds(7200)))
                    .setCheckinOpensAt(ts(t.minusSeconds(3600)))
                    .setCheckinClosesAt(ts(t.plusSeconds(3600)))
                    .build())
            .build();

    Optional<CheckinEventSessionsInfo> found = adapter.findSessionsByEvent(EVENT_ID);
    assertThat(found).isPresent();
    assertThat(found.get().organizationId()).isEqualTo(ORG_ID);
    assertThat(found.get().sessions()).hasSize(1);
  }

  @Test
  void getSessionTranslatesUnavailableToTicketCatalogUnavailable() {
    failWith = Status.UNAVAILABLE.withDescription("catalog down");

    assertThatThrownBy(() -> adapter.getSession(SESSION_ID))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
  }

  private static Timestamp ts(Instant instant) {
    return Timestamp.newBuilder()
        .setSeconds(instant.getEpochSecond())
        .setNanos(instant.getNano())
        .build();
  }
}
