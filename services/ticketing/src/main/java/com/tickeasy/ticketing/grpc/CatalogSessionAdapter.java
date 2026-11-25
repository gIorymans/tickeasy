package com.tickeasy.ticketing.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.EventSessionSummary;
import com.tickeasy.common.grpc.catalog.GetSessionRequest;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsRequest;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventRequest;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.CheckinSessionInfo;
import com.tickeasy.ticketing.model.dto.GeoPoint;
import com.tickeasy.ticketing.model.dto.LocalizedText;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads event and session metadata from Catalog (event_session.proto) over gRPC. */
@Slf4j
@Component
public class CatalogSessionAdapter extends BaseGrpcClient implements CheckinEventCatalogPort {

  private final EventSessionGrpc.EventSessionBlockingStub stub;
  private final long deadlineMs;

  public CatalogSessionAdapter(
      @Qualifier("catalogChannel") Channel channel,
      @Value("${tickeasy.ticketing.catalog.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Catalog gRPC deadline must be positive");
    }
    this.stub = EventSessionGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /**
   * Returns the current schedule of the session.
   *
   * @throws TicketException {@code TICKET_SESSION_NOT_FOUND} when Catalog does not know the
   *     session, {@code TICKET_CATALOG_UNAVAILABLE} when Catalog cannot answer
   */
  @Override
  public SessionSchedule getSession(UUID sessionId) {
    GetSessionRequest request =
        GetSessionRequest.newBuilder().setSessionId(sessionId.toString()).build();
    GetSessionResponse response;
    try {
      response =
          executeGrpc(
              () -> stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS).getSession(request));
    } catch (StatusRuntimeException ex) {
      if (ex.getStatus().getCode() == Status.Code.NOT_FOUND) {
        log.error("Catalog has no session {} referenced by issued tickets", sessionId);
        throw new TicketException(ErrorCode.TICKET_SESSION_NOT_FOUND);
      }
      log.error("Catalog GetSession failed for session {}", sessionId, ex);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    } catch (BusinessException ex) {
      // Catalog attached an error-code trailer, rebuilt by executeGrpc into its own
      // error code.
      ErrorCode catalogCode = ex.getErrorCode();
      boolean missing =
          catalogCode == ErrorCode.CATALOG_SESSION_NOT_FOUND
              || catalogCode == ErrorCode.RESOURCE_NOT_FOUND;
      if (missing) {
        log.error("Catalog has no session {} referenced by issued tickets", sessionId);
        throw new TicketException(ErrorCode.TICKET_SESSION_NOT_FOUND);
      }
      log.error("Catalog GetSession rejected session {} with {}", sessionId, catalogCode);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }
    return toSchedule(sessionId, response);
  }

  @Override
  public List<CheckinEventSummaryInfo> listCheckinEvents(
      Collection<UUID> organizationIds, Collection<UUID> eventIds) {
    boolean noOrgs = organizationIds == null || organizationIds.isEmpty();
    boolean noEvents = eventIds == null || eventIds.isEmpty();
    if (noOrgs && noEvents) {
      return List.of();
    }

    ListCheckinEventsRequest.Builder builder = ListCheckinEventsRequest.newBuilder();
    if (!noOrgs) {
      organizationIds.stream().map(UUID::toString).forEach(builder::addOrganizationIds);
    }
    if (!noEvents) {
      eventIds.stream().map(UUID::toString).forEach(builder::addEventIds);
    }
    ListCheckinEventsRequest request = builder.build();
    ListCheckinEventsResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .listCheckinEvents(request));
    } catch (StatusRuntimeException | BusinessException ex) {
      log.error("Catalog ListCheckinEvents failed", ex);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }

    List<CheckinEventSummaryInfo> result = new ArrayList<>(response.getEventsCount());
    for (CheckinEventSummary summary : response.getEventsList()) {
      result.add(toEventSummary(summary));
    }
    return List.copyOf(result);
  }

  @Override
  public Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId) {
    ListSessionsByEventRequest request =
        ListSessionsByEventRequest.newBuilder().setEventId(eventId.toString()).build();
    ListSessionsByEventResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .listSessionsByEvent(request));
    } catch (StatusRuntimeException ex) {
      if (ex.getStatus().getCode() == Status.Code.NOT_FOUND) {
        return Optional.empty();
      }
      log.error("Catalog ListSessionsByEvent failed for event {}", eventId, ex);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    } catch (BusinessException ex) {
      ErrorCode catalogCode = ex.getErrorCode();
      boolean missing =
          catalogCode == ErrorCode.CATALOG_EVENT_NOT_FOUND
              || catalogCode == ErrorCode.RESOURCE_NOT_FOUND;
      if (missing) {
        return Optional.empty();
      }
      log.error("Catalog ListSessionsByEvent rejected event {} with {}", eventId, catalogCode);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }

    UUID resolvedEventId = parseRequiredUuid(response.getEventId(), "eventId");
    UUID organizationId = parseOptionalUuid(response.getOrganizationId());
    List<CheckinSessionInfo> sessions = new ArrayList<>(response.getSessionsCount());
    for (EventSessionSummary summary : response.getSessionsList()) {
      sessions.add(toSessionInfo(summary));
    }
    return Optional.of(
        new CheckinEventSessionsInfo(resolvedEventId, organizationId, List.copyOf(sessions)));
  }

  private SessionSchedule toSchedule(UUID sessionId, GetSessionResponse response) {
    boolean complete =
        response.hasStartsAt()
            && response.hasEndsAt()
            && response.hasCheckinOpensAt()
            && response.hasCheckinClosesAt();
    if (!complete) {
      log.error("Catalog returned an incomplete schedule for session {}", sessionId);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }
    UUID eventId = parseRequiredUuid(response.getEventId(), "eventId");
    UUID organizationId = parseOptionalUuid(response.getOrganizationId());
    return new SessionSchedule(
        sessionId,
        eventId,
        toInstant(response.getStartsAt()),
        toInstant(response.getEndsAt()),
        toInstant(response.getCheckinOpensAt()),
        toInstant(response.getCheckinClosesAt()),
        response.getStatus(),
        response.hasEventName() ? toText(response.getEventName()) : null,
        blankToNull(response.getEventSlug()),
        blankToNull(response.getEventStatus()),
        response.hasVenueName() ? toText(response.getVenueName()) : null,
        response.hasVenueAddress() ? toText(response.getVenueAddress()) : null,
        response.hasVenueLocation() ? toPoint(response.getVenueLocation()) : null,
        response.hasCityName() ? toText(response.getCityName()) : null,
        organizationId);
  }

  private CheckinEventSummaryInfo toEventSummary(CheckinEventSummary summary) {
    UUID eventId = parseRequiredUuid(summary.getEventId(), "eventId");
    UUID organizationId = parseOptionalUuid(summary.getOrganizationId());
    return new CheckinEventSummaryInfo(
        eventId,
        organizationId,
        blankToNull(summary.getSlug()),
        blankToNull(summary.getStatus()),
        summary.hasName() ? toText(summary.getName()) : null,
        summary.hasVenueName() ? toText(summary.getVenueName()) : null,
        summary.hasVenueAddress() ? toText(summary.getVenueAddress()) : null,
        summary.hasCityName() ? toText(summary.getCityName()) : null,
        blankToNull(summary.getBannerUrl()));
  }

  private CheckinSessionInfo toSessionInfo(EventSessionSummary summary) {
    UUID sessionId = parseRequiredUuid(summary.getSessionId(), "sessionId");
    boolean complete =
        summary.hasStartsAt()
            && summary.hasEndsAt()
            && summary.hasCheckinOpensAt()
            && summary.hasCheckinClosesAt();
    if (!complete) {
      log.error("Catalog returned an incomplete session summary for session {}", sessionId);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }
    return new CheckinSessionInfo(
        sessionId,
        summary.getSessionNo(),
        toInstant(summary.getStartsAt()),
        toInstant(summary.getEndsAt()),
        toInstant(summary.getCheckinOpensAt()),
        toInstant(summary.getCheckinClosesAt()),
        summary.getStatus());
  }

  private UUID parseRequiredUuid(String raw, String fieldName) {
    try {
      return UUID.fromString(raw);
    } catch (IllegalArgumentException ex) {
      log.error("Catalog returned a malformed {} in gRPC response", fieldName);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }
  }

  private UUID parseOptionalUuid(String raw) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return parseRequiredUuid(raw, "organizationId");
  }

  private static LocalizedText toText(com.tickeasy.common.grpc.catalog.LocalizedText text) {
    return new LocalizedText(text.getVi(), blankToNull(text.getEn()));
  }

  private static GeoPoint toPoint(com.tickeasy.common.grpc.catalog.GeoPoint point) {
    return new GeoPoint(point.getLat(), point.getLng());
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }

  private static Instant toInstant(Timestamp timestamp) {
    return Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
  }
}
