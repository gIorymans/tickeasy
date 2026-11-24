package com.tickeasy.catalog.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.GeoPoint;
import com.tickeasy.common.grpc.catalog.GetSessionRequest;
import com.tickeasy.common.grpc.catalog.GetSessionResponse;
import com.tickeasy.common.grpc.catalog.LocalizedText;
import com.tickeasy.common.validation.Patterns;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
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

  private final EventSessionRepository sessions;
  private final EventRepository events;

  /** Returns the schedule of one undeleted session, whatever its status, with its event data. */
  @Override
  public void getSession(GetSessionRequest request, StreamObserver<GetSessionResponse> observer) {
    respond(observer, () -> buildResponse(request.getSessionId()));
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

  /** Session ids are canonical UUID strings; the stored form is lowercase. */
  private String parseSessionId(String value) {
    boolean valid = value != null && value.matches(Patterns.UUID);
    if (!valid) {
      throw new EventException(ErrorCode.CATALOG_SESSION_ID_INVALID);
    }
    return value.toLowerCase(Locale.ROOT);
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
        errorCode == ErrorCode.CATALOG_SESSION_NOT_FOUND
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
