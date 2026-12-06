package com.tickeasy.catalog.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.catalog.model.enums.PlatformSystemParameterGroup;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.RefundRequestRepository;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsRequest;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsResponse;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.EventSessionSummary;
import com.tickeasy.common.grpc.catalog.GeoPoint;
import com.tickeasy.common.grpc.catalog.GetSalesLimitsRequest;
import com.tickeasy.common.grpc.catalog.GetSalesLimitsResponse;
import com.tickeasy.common.grpc.catalog.GetSessionRequest;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsRequest;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsResponse;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsRequest;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventRequest;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import com.tickeasy.common.grpc.catalog.LocalizedText;
import com.tickeasy.common.validation.Patterns;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.time.Instant;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Internal gRPC boundary called by Ticketing (event_session.proto). Business failures carry their
 * ErrorCode name in the {@code error-code} trailer so the caller's adapter can rebuild them.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EventSessionGrpcService extends EventSessionGrpc.EventSessionImplBase {

  private static final Set<EventStatus> UNFINISHED_EVENT_STATUSES =
      EnumSet.of(
          EventStatus.DRAFT,
          EventStatus.PENDING_APPROVAL,
          EventStatus.APPROVED,
          EventStatus.PUBLISHED);

  private final EventSessionRepository sessions;
  private final EventRepository events;
  private final RefundRequestRepository refundRequests;
  private final PlatformConfigRepository platformConfigs;

  /** Returns the schedule of one undeleted session, whatever its status, with its event data. */
  @Override
  public void getSalesLimits(
      GetSalesLimitsRequest request, StreamObserver<GetSalesLimitsResponse> responseObserver) {
    PlatformSystemParameterGroup.Definition definition =
        PlatformSystemParameterGroup.holdTicketLimit();
    Integer stored =
        definition.readFrom(
            platformConfigs
                .findByKey(PlatformSystemParameterGroup.OPERATIONS.getConfigKey())
                .orElse(null));
    responseObserver.onNext(
        GetSalesLimitsResponse.newBuilder()
            .setMaxTicketsPerHold(stored != null ? stored : definition.defaultValue())
            .build());
    responseObserver.onCompleted();
  }

  @Override
  public void getSession(GetSessionRequest request, StreamObserver<GetSessionResponse> observer) {
    respond(observer, () -> buildResponse(request.getSessionId()));
  }

  /** Returns deduplicated undeleted events matching the given organizations and/or event IDs. */
  @Override
  public void listCheckinEvents(
      ListCheckinEventsRequest request, StreamObserver<ListCheckinEventsResponse> observer) {
    respond(observer, () -> buildCheckinEventsResponse(request));
  }

  /** Returns undeleted sessions of an event ordered by start time and session number. */
  @Override
  public void listSessionsByEvent(
      ListSessionsByEventRequest request, StreamObserver<ListSessionsByEventResponse> observer) {
    respond(observer, () -> buildSessionsByEventResponse(request.getEventId()));
  }

  @Override
  public void checkEventPendingRefunds(
      CheckEventPendingRefundsRequest request,
      StreamObserver<CheckEventPendingRefundsResponse> observer) {
    respond(observer, () -> buildPendingRefundsResponse(request.getEventId()));
  }

  @Override
  public void hasUnfinishedEvents(
      HasUnfinishedEventsRequest request, StreamObserver<HasUnfinishedEventsResponse> observer) {
    respond(observer, () -> buildHasUnfinishedEventsResponse(request.getOrganizationId()));
  }

  private HasUnfinishedEventsResponse buildHasUnfinishedEventsResponse(String organizationId) {
    if (organizationId == null || !organizationId.matches(Patterns.UUID)) {
      throw Status.INVALID_ARGUMENT
          .withDescription("Organization id must be a canonical UUID")
          .asRuntimeException();
    }
    UUID orgId = UUID.fromString(organizationId);
    boolean hasUnfinished =
        events.existsByOrgIdAndStatusInAndDeletedAtIsNull(orgId, UNFINISHED_EVENT_STATUSES);
    return HasUnfinishedEventsResponse.newBuilder().setHasUnfinishedEvents(hasUnfinished).build();
  }

  private GetSessionResponse buildResponse(String sessionId) {
    String id = parseSessionId(sessionId);
    EventSession session =
        sessions
            .findById(id)
            .filter(found -> found.getDeletedAt() == null)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SESSION_NOT_FOUND));

    GetSessionResponse.Builder response =
        GetSessionResponse.newBuilder()
            .setSessionId(session.getId())
            .setEventId(session.getEventId().toString())
            .setSessionNo(session.getSessionNo())
            .setStatus(session.getStatus().name());
    setTimestamp(session.getStartsAt(), response::setStartsAt);
    setTimestamp(session.getEndsAt(), response::setEndsAt);
    setTimestamp(session.getCheckinOpensAt(), response::setCheckinOpensAt);
    setTimestamp(session.getCheckinClosesAt(), response::setCheckinClosesAt);

    Optional<Event> event = events.findById(session.getEventId());
    event.ifPresent(found -> addEvent(response, found));
    return response.build();
  }

  private void addEvent(GetSessionResponse.Builder response, Event event) {
    if (event.getOrgId() != null) {
      response.setOrganizationId(event.getOrgId().toString());
    }
    response.setEventSlug(nullToEmpty(event.getSlug()));
    if (event.getStatus() != null) {
      response.setEventStatus(event.getStatus().name());
    }
    if (event.getName() != null) {
      response.setEventName(toText(event.getName()));
    }
    Event.Venue venue = event.getVenue();
    if (venue == null) {
      return;
    }
    if (venue.getName() != null) {
      response.setVenueName(toText(venue.getName()));
    }
    if (venue.getAddress() != null) {
      response.setVenueAddress(toText(venue.getAddress()));
    }
    if (venue.getCity() != null && venue.getCity().getName() != null) {
      response.setCityName(toText(venue.getCity().getName()));
    }
    addLocation(response, venue.getLocation());
  }

  /** Catalog stores GeoJSON [longitude, latitude]. */
  private void addLocation(GetSessionResponse.Builder response, Event.GeoPoint location) {
    if (location == null || location.getCoordinates() == null) {
      return;
    }
    List<Double> coordinates = location.getCoordinates();
    if (coordinates.size() != 2) {
      return;
    }
    GeoPoint point =
        GeoPoint.newBuilder().setLng(coordinates.get(0)).setLat(coordinates.get(1)).build();
    response.setVenueLocation(point);
  }

  /** Consumers render either language, so a missing translation carries the original text. */
  private LocalizedText toText(Category.LocalizedString text) {
    com.tickeasy.catalog.model.dto.event.LocalizedText filled =
        LocalizedTextMapper.withFallback(text);
    return LocalizedText.newBuilder()
        .setVi(nullToEmpty(filled == null ? null : filled.vi()))
        .setEn(nullToEmpty(filled == null ? null : filled.en()))
        .build();
  }

  private ListCheckinEventsResponse buildCheckinEventsResponse(ListCheckinEventsRequest request) {
    Set<UUID> orgIds = new LinkedHashSet<>();
    for (String orgId : request.getOrganizationIdsList()) {
      orgIds.add(parseUuid(orgId, ErrorCode.CATALOG_ORGANIZATION_ID_INVALID));
    }
    Set<UUID> eventIds = new LinkedHashSet<>();
    for (String eventId : request.getEventIdsList()) {
      eventIds.add(parseUuid(eventId, ErrorCode.CATALOG_EVENT_ID_INVALID));
    }
    if (orgIds.isEmpty() && eventIds.isEmpty()) {
      return ListCheckinEventsResponse.getDefaultInstance();
    }

    Map<UUID, Event> deduplicated = new LinkedHashMap<>();
    if (!orgIds.isEmpty()) {
      for (Event event : events.findByOrgIdInAndDeletedAtIsNull(orgIds)) {
        if (event.getId() != null) {
          deduplicated.putIfAbsent(event.getId(), event);
        }
      }
    }
    if (!eventIds.isEmpty()) {
      for (Event event : events.findByIdInAndDeletedAtIsNull(eventIds)) {
        if (event.getId() != null) {
          deduplicated.putIfAbsent(event.getId(), event);
        }
      }
    }

    ListCheckinEventsResponse.Builder response = ListCheckinEventsResponse.newBuilder();
    for (Event event : deduplicated.values()) {
      response.addEvents(toCheckinEventSummary(event));
    }
    return response.build();
  }

  private ListSessionsByEventResponse buildSessionsByEventResponse(String rawEventId) {
    UUID eventId = parseUuid(rawEventId, ErrorCode.CATALOG_EVENT_ID_INVALID);
    Event event =
        events
            .findByIdAndDeletedAtIsNull(eventId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND));

    List<EventSession> foundSessions =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(eventId);

    ListSessionsByEventResponse.Builder response =
        ListSessionsByEventResponse.newBuilder().setEventId(event.getId().toString());
    if (event.getOrgId() != null) {
      response.setOrganizationId(event.getOrgId().toString());
    }
    for (EventSession session : foundSessions) {
      response.addSessions(toEventSessionSummary(session));
    }
    return response.build();
  }

  private CheckEventPendingRefundsResponse buildPendingRefundsResponse(String rawEventId) {
    UUID eventId = parseUuid(rawEventId, ErrorCode.CATALOG_EVENT_ID_INVALID);
    long pendingCount =
        refundRequests.countByEventIdAndStatusIn(eventId, RefundRequest.UNFINISHED_STATUSES);
    int boundedCount =
        pendingCount <= 0L
            ? 0
            : (pendingCount >= Integer.MAX_VALUE ? Integer.MAX_VALUE : (int) pendingCount);
    return CheckEventPendingRefundsResponse.newBuilder()
        .setHasPendingRefundRequests(pendingCount > 0L)
        .setPendingCount(boundedCount)
        .build();
  }

  private CheckinEventSummary toCheckinEventSummary(Event event) {
    CheckinEventSummary.Builder builder =
        CheckinEventSummary.newBuilder()
            .setEventId(event.getId().toString())
            .setOrganizationId(event.getOrgId() != null ? event.getOrgId().toString() : "")
            .setSlug(nullToEmpty(event.getSlug()))
            .setStatus(event.getStatus() != null ? event.getStatus().name() : "")
            .setBannerUrl(nullToEmpty(event.getBannerUrl()));
    if (event.getName() != null) {
      builder.setName(toText(event.getName()));
    }
    Event.Venue venue = event.getVenue();
    if (venue != null) {
      if (venue.getName() != null) {
        builder.setVenueName(toText(venue.getName()));
      }
      if (venue.getAddress() != null) {
        builder.setVenueAddress(toText(venue.getAddress()));
      }
      if (venue.getCity() != null && venue.getCity().getName() != null) {
        builder.setCityName(toText(venue.getCity().getName()));
      }
    }
    return builder.build();
  }

  private EventSessionSummary toEventSessionSummary(EventSession session) {
    EventSessionSummary.Builder builder =
        EventSessionSummary.newBuilder().setSessionId(nullToEmpty(session.getId()));
    if (session.getSessionNo() != null) {
      builder.setSessionNo(session.getSessionNo());
    }
    if (session.getStatus() != null) {
      builder.setStatus(session.getStatus().name());
    }
    setTimestamp(session.getStartsAt(), builder::setStartsAt);
    setTimestamp(session.getEndsAt(), builder::setEndsAt);
    setTimestamp(session.getCheckinOpensAt(), builder::setCheckinOpensAt);
    setTimestamp(session.getCheckinClosesAt(), builder::setCheckinClosesAt);
    return builder.build();
  }

  /** Session ids are canonical UUID strings; the stored form is lowercase. */
  private String parseSessionId(String value) {
    boolean valid = value != null && value.matches(Patterns.UUID);
    if (!valid) {
      throw new EventException(ErrorCode.CATALOG_SESSION_ID_INVALID);
    }
    return value.toLowerCase(Locale.ROOT);
  }

  private UUID parseUuid(String value, ErrorCode errorCode) {
    boolean valid = value != null && value.matches(Patterns.UUID);
    if (!valid) {
      throw new EventException(errorCode);
    }
    return UUID.fromString(value);
  }

  private void setTimestamp(Instant instant, Consumer<Timestamp> setter) {
    if (instant == null) {
      return;
    }
    Timestamp timestamp =
        Timestamp.newBuilder()
            .setSeconds(instant.getEpochSecond())
            .setNanos(instant.getNano())
            .build();
    setter.accept(timestamp);
  }

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (EventException ex) {
      observer.onError(toStatusException(ex));
      return;
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Catalog session gRPC call failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal catalog error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }

  private StatusRuntimeException toStatusException(EventException ex) {
    ErrorCode errorCode = ex.getErrorCode();
    Status status =
        (errorCode == ErrorCode.CATALOG_SESSION_NOT_FOUND
                || errorCode == ErrorCode.CATALOG_EVENT_NOT_FOUND)
            ? Status.NOT_FOUND
            : Status.INVALID_ARGUMENT;
    Metadata trailers = new Metadata();
    trailers.put(ErrorMappingInterceptor.ERROR_CODE_KEY, errorCode.name());
    return status.withDescription(ex.getMessage()).asRuntimeException(trailers);
  }

  private String nullToEmpty(String value) {
    return value == null ? "" : value;
  }
}
