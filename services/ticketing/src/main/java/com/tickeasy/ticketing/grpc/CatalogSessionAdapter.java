package com.tickeasy.ticketing.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.GetSessionRequest;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.model.dto.GeoPoint;
import com.tickeasy.ticketing.model.dto.LocalizedText;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Reads session schedules from Catalog (event_session.proto), the owner of session times. */
@Slf4j
@Component
public class CatalogSessionAdapter extends BaseGrpcClient {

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
      // Catalog attached an error-code trailer, rebuilt by executeGrpc into its own error code.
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
    UUID eventId;
    try {
      eventId = UUID.fromString(response.getEventId());
    } catch (IllegalArgumentException ex) {
      log.error("Catalog returned a malformed event id for session {}", sessionId);
      throw new TicketException(ErrorCode.TICKET_CATALOG_UNAVAILABLE);
    }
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
        response.hasCityName() ? toText(response.getCityName()) : null);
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
