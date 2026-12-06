package com.tickeasy.catalog.grpc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.RefundRequestRepository;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsRequest;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsResponse;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.EventSessionSummary;
import com.tickeasy.common.grpc.catalog.GetSessionRequest;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsRequest;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsResponse;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsRequest;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventRequest;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class EventSessionGrpcServiceTest {

  private EventSessionRepository sessionRepository;
  private EventRepository eventRepository;
  private RefundRequestRepository refundRequestRepository;
  private EventSessionGrpcService grpcService;

  @BeforeEach
  void setUp() {
    sessionRepository = mock(EventSessionRepository.class);
    eventRepository = mock(EventRepository.class);
    refundRequestRepository = mock(RefundRequestRepository.class);
    grpcService =
        new EventSessionGrpcService(
            sessionRepository,
            eventRepository,
            refundRequestRepository,
            mock(PlatformConfigRepository.class));
  }

  @Test
  void listCheckinEventsMergesAndDeduplicatesOrgAndEventQueries() {
    UUID orgId = UUID.randomUUID();
    UUID sharedEventId = UUID.randomUUID();
    UUID orgOnlyEventId = UUID.randomUUID();
    UUID directEventId = UUID.randomUUID();
    UUID directOrgId = UUID.randomUUID();

    Event sharedEvent = sampleEvent(sharedEventId, orgId, "shared-event");
    Event orgOnlyEvent = sampleEvent(orgOnlyEventId, orgId, "org-only-event");
    Event directEvent = sampleEvent(directEventId, directOrgId, "direct-event");

    when(eventRepository.findByOrgIdInAndDeletedAtIsNull(any()))
        .thenReturn(List.of(sharedEvent, orgOnlyEvent));
    when(eventRepository.findByIdInAndDeletedAtIsNull(any()))
        .thenReturn(List.of(sharedEvent, directEvent));

    RecordingObserver<ListCheckinEventsResponse> observer = new RecordingObserver<>();
    grpcService.listCheckinEvents(
        ListCheckinEventsRequest.newBuilder()
            .addOrganizationIds(orgId.toString())
            .addEventIds(sharedEventId.toString())
            .addEventIds(directEventId.toString())
            .build(),
        observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getEventsList())
        .extracting(CheckinEventSummary::getEventId)
        .containsExactly(
            sharedEventId.toString(), orgOnlyEventId.toString(), directEventId.toString());

    CheckinEventSummary first = observer.value.getEvents(0);
    assertThat(first.getOrganizationId()).isEqualTo(orgId.toString());
    assertThat(first.getSlug()).isEqualTo("shared-event");
    assertThat(first.getStatus()).isEqualTo("PUBLISHED");
    assertThat(first.getName().getVi()).isEqualTo("Su kien");
    assertThat(first.getName().getEn()).isEqualTo("Su kien");
    assertThat(first.getVenueName().getVi()).isEqualTo("Nha hat");
    assertThat(first.getVenueAddress().getEn()).isEqualTo("123 Le Loi");
    assertThat(first.getCityName().getVi()).isEqualTo("TP HCM");
    assertThat(first.getBannerUrl()).isEqualTo("https://cdn.tickeasy.vn/banner.jpg");
  }

  @Test
  void listCheckinEventsReturnsEmptyWithoutQueryingWhenInputsEmpty() {
    RecordingObserver<ListCheckinEventsResponse> observer = new RecordingObserver<>();
    grpcService.listCheckinEvents(ListCheckinEventsRequest.getDefaultInstance(), observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getEventsList()).isEmpty();
    verifyNoInteractions(eventRepository, sessionRepository);
  }

  @Test
  void listCheckinEventsRejectsMalformedUuidWithInvalidArgument() {
    RecordingObserver<ListCheckinEventsResponse> observer = new RecordingObserver<>();
    grpcService.listCheckinEvents(
        ListCheckinEventsRequest.newBuilder().addOrganizationIds("invalid-uuid").build(), observer);

    assertStatus(observer.error, Status.Code.INVALID_ARGUMENT);
    verifyNoInteractions(eventRepository, sessionRepository);
  }

  @Test
  void listSessionsByEventReturnsChronologicalSessions() {
    UUID eventId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    Event event = sampleEvent(eventId, orgId, "concert-night");

    EventSession firstSession =
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(eventId)
            .sessionNo(1)
            .startsAt(Instant.parse("2026-12-01T12:00:00Z"))
            .endsAt(Instant.parse("2026-12-01T15:00:00Z"))
            .checkinOpensAt(Instant.parse("2026-12-01T10:00:00Z"))
            .checkinClosesAt(Instant.parse("2026-12-01T14:30:00Z"))
            .status(EventSessionStatus.SCHEDULED)
            .build();
    EventSession secondSession =
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(eventId)
            .sessionNo(2)
            .startsAt(Instant.parse("2026-12-02T12:00:00Z"))
            .endsAt(Instant.parse("2026-12-02T15:00:00Z"))
            .checkinOpensAt(Instant.parse("2026-12-02T10:00:00Z"))
            .checkinClosesAt(Instant.parse("2026-12-02T14:30:00Z"))
            .status(EventSessionStatus.COMPLETED)
            .build();

    when(eventRepository.findByIdAndDeletedAtIsNull(eventId)).thenReturn(Optional.of(event));
    when(sessionRepository.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(eventId))
        .thenReturn(List.of(firstSession, secondSession));

    RecordingObserver<ListSessionsByEventResponse> observer = new RecordingObserver<>();
    grpcService.listSessionsByEvent(
        ListSessionsByEventRequest.newBuilder().setEventId(eventId.toString()).build(), observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getEventId()).isEqualTo(eventId.toString());
    assertThat(observer.value.getOrganizationId()).isEqualTo(orgId.toString());
    assertThat(observer.value.getSessionsList())
        .extracting(EventSessionSummary::getSessionId, EventSessionSummary::getSessionNo)
        .containsExactly(
            org.assertj.core.groups.Tuple.tuple(firstSession.getId(), 1),
            org.assertj.core.groups.Tuple.tuple(secondSession.getId(), 2));
    assertThat(observer.value.getSessions(0).getStatus()).isEqualTo("SCHEDULED");
    assertThat(observer.value.getSessions(0).getCheckinOpensAt().getSeconds())
        .isEqualTo(Instant.parse("2026-12-01T10:00:00Z").getEpochSecond());
  }

  @Test
  void listSessionsByEventReturnsNotFoundWhenEventMissing() {
    UUID eventId = UUID.randomUUID();
    when(eventRepository.findByIdAndDeletedAtIsNull(eventId)).thenReturn(Optional.empty());

    RecordingObserver<ListSessionsByEventResponse> observer = new RecordingObserver<>();
    grpcService.listSessionsByEvent(
        ListSessionsByEventRequest.newBuilder().setEventId(eventId.toString()).build(), observer);

    assertStatus(observer.error, Status.Code.NOT_FOUND);
    verifyNoInteractions(sessionRepository);
  }

  @Test
  void listSessionsByEventRejectsMalformedEventId() {
    RecordingObserver<ListSessionsByEventResponse> observer = new RecordingObserver<>();
    grpcService.listSessionsByEvent(
        ListSessionsByEventRequest.newBuilder().setEventId("bad-id").build(), observer);

    assertStatus(observer.error, Status.Code.INVALID_ARGUMENT);
    verifyNoInteractions(eventRepository, sessionRepository);
  }

  @Test
  void getSessionPopulatesOrganizationIdFromParentEvent() {
    UUID eventId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    String sessionId = UUID.randomUUID().toString();

    EventSession session =
        EventSession.builder()
            .id(sessionId)
            .eventId(eventId)
            .sessionNo(1)
            .startsAt(Instant.parse("2026-12-01T12:00:00Z"))
            .endsAt(Instant.parse("2026-12-01T15:00:00Z"))
            .checkinOpensAt(Instant.parse("2026-12-01T10:00:00Z"))
            .checkinClosesAt(Instant.parse("2026-12-01T14:30:00Z"))
            .status(EventSessionStatus.SCHEDULED)
            .build();
    Event event = sampleEvent(eventId, orgId, "concert-night");

    when(sessionRepository.findById(sessionId)).thenReturn(Optional.of(session));
    when(eventRepository.findById(eventId)).thenReturn(Optional.of(event));

    RecordingObserver<GetSessionResponse> observer = new RecordingObserver<>();
    grpcService.getSession(
        GetSessionRequest.newBuilder().setSessionId(sessionId).build(), observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getEventId()).isEqualTo(eventId.toString());
    assertThat(observer.value.getOrganizationId()).isEqualTo(orgId.toString());
  }

  @Test
  void checkEventPendingRefundsReturnsPendingStatusAndCount() {
    UUID eventId = UUID.randomUUID();
    when(refundRequestRepository.countByEventIdAndStatusIn(
            eventId, RefundRequest.UNFINISHED_STATUSES))
        .thenReturn(2L);

    RecordingObserver<CheckEventPendingRefundsResponse> pendingObserver = new RecordingObserver<>();
    grpcService.checkEventPendingRefunds(
        CheckEventPendingRefundsRequest.newBuilder().setEventId(eventId.toString()).build(),
        pendingObserver);

    assertThat(pendingObserver.error).isNull();
    assertThat(pendingObserver.completed).isTrue();
    assertThat(pendingObserver.value.getHasPendingRefundRequests()).isTrue();
    assertThat(pendingObserver.value.getPendingCount()).isEqualTo(2);

    when(refundRequestRepository.countByEventIdAndStatusIn(
            eventId, RefundRequest.UNFINISHED_STATUSES))
        .thenReturn(0L);

    RecordingObserver<CheckEventPendingRefundsResponse> cleanObserver = new RecordingObserver<>();
    grpcService.checkEventPendingRefunds(
        CheckEventPendingRefundsRequest.newBuilder().setEventId(eventId.toString()).build(),
        cleanObserver);

    assertThat(cleanObserver.error).isNull();
    assertThat(cleanObserver.completed).isTrue();
    assertThat(cleanObserver.value.getHasPendingRefundRequests()).isFalse();
    assertThat(cleanObserver.value.getPendingCount()).isZero();
  }

  @Test
  void checkEventPendingRefundsRejectsInvalidEventId() {
    RecordingObserver<CheckEventPendingRefundsResponse> observer = new RecordingObserver<>();
    grpcService.checkEventPendingRefunds(
        CheckEventPendingRefundsRequest.newBuilder().setEventId("not-a-uuid").build(), observer);

    assertStatus(observer.error, Status.Code.INVALID_ARGUMENT);
    StatusRuntimeException statusException = (StatusRuntimeException) observer.error;
    assertThat(statusException.getTrailers().get(ErrorMappingInterceptor.ERROR_CODE_KEY))
        .isEqualTo(ErrorCode.CATALOG_EVENT_ID_INVALID.name());
    verifyNoInteractions(refundRequestRepository);
  }

  @Test
  void checkEventPendingRefundsClampsOverflowCountToIntegerMaxValue() {
    UUID eventId = UUID.randomUUID();
    when(refundRequestRepository.countByEventIdAndStatusIn(
            eventId, RefundRequest.UNFINISHED_STATUSES))
        .thenReturn((long) Integer.MAX_VALUE + 5L);

    RecordingObserver<CheckEventPendingRefundsResponse> observer = new RecordingObserver<>();
    grpcService.checkEventPendingRefunds(
        CheckEventPendingRefundsRequest.newBuilder().setEventId(eventId.toString()).build(),
        observer);

    assertThat(observer.error).isNull();
    assertThat(observer.completed).isTrue();
    assertThat(observer.value.getHasPendingRefundRequests()).isTrue();
    assertThat(observer.value.getPendingCount()).isEqualTo(Integer.MAX_VALUE);
  }

  private Event sampleEvent(UUID eventId, UUID orgId, String slug) {
    return Event.builder()
        .id(eventId)
        .orgId(orgId)
        .slug(slug)
        .status(EventStatus.PUBLISHED)
        .bannerUrl("https://cdn.tickeasy.vn/banner.jpg")
        .name(Category.LocalizedString.builder().vi("Su kien").build())
        .venue(
            Event.Venue.builder()
                .name(Category.LocalizedString.builder().vi("Nha hat").en("Theater").build())
                .address(Category.LocalizedString.builder().en("123 Le Loi").build())
                .city(
                    Event.City.builder()
                        .code("HCM")
                        .name(Category.LocalizedString.builder().vi("TP HCM").build())
                        .build())
                .build())
        .build();
  }

  private void assertStatus(Throwable error, Status.Code expectedCode) {
    assertThat(error).isInstanceOf(StatusRuntimeException.class);
    StatusRuntimeException statusException = (StatusRuntimeException) error;
    assertThat(statusException.getStatus().getCode()).isEqualTo(expectedCode);
  }

  @Test
  void hasUnfinishedEventsReturnsRepositoryFlagForValidOrgId() {
    UUID orgId = UUID.randomUUID();
    when(eventRepository.existsByOrgIdAndStatusInAndDeletedAtIsNull(
            orgId,
            java.util.EnumSet.of(
                EventStatus.DRAFT,
                EventStatus.PENDING_APPROVAL,
                EventStatus.APPROVED,
                EventStatus.PUBLISHED)))
        .thenReturn(true, false);

    RecordingObserver<HasUnfinishedEventsResponse> trueObserver = new RecordingObserver<>();
    grpcService.hasUnfinishedEvents(
        HasUnfinishedEventsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        trueObserver);
    assertThat(trueObserver.error).isNull();
    assertThat(trueObserver.completed).isTrue();
    assertThat(trueObserver.value.getHasUnfinishedEvents()).isTrue();

    RecordingObserver<HasUnfinishedEventsResponse> falseObserver = new RecordingObserver<>();
    grpcService.hasUnfinishedEvents(
        HasUnfinishedEventsRequest.newBuilder().setOrganizationId(orgId.toString()).build(),
        falseObserver);
    assertThat(falseObserver.error).isNull();
    assertThat(falseObserver.completed).isTrue();
    assertThat(falseObserver.value.getHasUnfinishedEvents()).isFalse();
  }

  @Test
  void hasUnfinishedEventsRejectsMalformedOrgIdWithInvalidArgument() {
    RecordingObserver<HasUnfinishedEventsResponse> observer = new RecordingObserver<>();
    grpcService.hasUnfinishedEvents(
        HasUnfinishedEventsRequest.newBuilder().setOrganizationId("not-a-uuid").build(), observer);

    assertThat(observer.completed).isFalse();
    assertStatus(observer.error, Status.Code.INVALID_ARGUMENT);
    verifyNoInteractions(eventRepository);
  }

  private static final class RecordingObserver<T> implements StreamObserver<T> {
    private T value;
    private Throwable error;
    private boolean completed;

    @Override
    public void onNext(T value) {
      this.value = value;
    }

    @Override
    public void onError(Throwable throwable) {
      this.error = throwable;
    }

    @Override
    public void onCompleted() {
      this.completed = true;
    }
  }
}
