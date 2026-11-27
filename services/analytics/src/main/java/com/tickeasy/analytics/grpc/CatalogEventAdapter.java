package com.tickeasy.analytics.grpc;

import com.google.protobuf.Timestamp;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.catalog.CheckinEventSummary;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.EventSessionSummary;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsRequest;
import com.tickeasy.common.grpc.catalog.ListCheckinEventsResponse;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventRequest;
import com.tickeasy.common.grpc.catalog.ListSessionsByEventResponse;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class CatalogEventAdapter extends BaseGrpcClient implements CatalogEventPort {

  private final EventSessionGrpc.EventSessionBlockingStub stub;
  private final long deadlineMs;

  public CatalogEventAdapter(
      @Qualifier("catalogChannel") Channel channel,
      @Value("${tickeasy.analytics.catalog.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Catalog gRPC deadline must be positive");
    }
    this.stub = EventSessionGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  @Override
  public CatalogEventSessions getEventSessions(UUID eventId) {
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
        throw new BusinessException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
      }
      if (ex.getStatus().getCode() == Status.Code.INVALID_ARGUMENT) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error("Catalog ListSessionsByEvent failed for event {}", eventId, ex);
      throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
    } catch (BusinessException ex) {
      ErrorCode code = ex.getErrorCode();
      if (code == ErrorCode.CATALOG_EVENT_NOT_FOUND || code == ErrorCode.RESOURCE_NOT_FOUND) {
        throw new BusinessException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
      }
      if (code == ErrorCode.CATALOG_EVENT_ID_INVALID) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error("Catalog ListSessionsByEvent rejected event {} with {}", eventId, code);
      throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
    }

    UUID resolvedEventId = parseRequiredUuid(response.getEventId(), "eventId");
    UUID organizationId = parseOptionalUuid(response.getOrganizationId(), "organizationId");
    List<CatalogSessionInfo> sessions = new ArrayList<>(response.getSessionsCount());
    for (EventSessionSummary summary : response.getSessionsList()) {
      sessions.add(toSessionInfo(summary));
    }
    return new CatalogEventSessions(resolvedEventId, organizationId, List.copyOf(sessions));
  }

  @Override
  public Map<UUID, CatalogEventSummary> listEventsByIds(Collection<UUID> eventIds) {
    if (eventIds == null || eventIds.isEmpty()) {
      return Map.of();
    }
    ListCheckinEventsRequest.Builder builder = ListCheckinEventsRequest.newBuilder();
    eventIds.stream().map(UUID::toString).distinct().forEach(builder::addEventIds);
    ListCheckinEventsRequest request = builder.build();
    ListCheckinEventsResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .listCheckinEvents(request));
    } catch (StatusRuntimeException | BusinessException ex) {
      log.warn("Catalog ListCheckinEvents unavailable for dashboard enrichment", ex);
      return Map.of();
    }

    Map<UUID, CatalogEventSummary> summaries = new LinkedHashMap<>();
    for (CheckinEventSummary item : response.getEventsList()) {
      UUID id = tryParseUuid(item.getEventId(), "eventId");
      if (id == null) {
        continue;
      }
      summaries.put(
          id,
          new CatalogEventSummary(
              id,
              tryParseUuid(item.getOrganizationId(), "organizationId"),
              item.hasName() ? blankToNull(item.getName().getVi()) : null,
              item.hasName() ? blankToNull(item.getName().getEn()) : null,
              blankToNull(item.getSlug()),
              blankToNull(item.getStatus())));
    }
    return Map.copyOf(summaries);
  }

  private CatalogSessionInfo toSessionInfo(EventSessionSummary summary) {
    UUID sessionId = parseRequiredUuid(summary.getSessionId(), "sessionId");
    return new CatalogSessionInfo(
        sessionId,
        summary.getSessionNo(),
        blankToNull(summary.getStatus()),
        summary.hasStartsAt() ? toInstant(summary.getStartsAt()) : null,
        summary.hasEndsAt() ? toInstant(summary.getEndsAt()) : null,
        summary.hasCheckinOpensAt() ? toInstant(summary.getCheckinOpensAt()) : null,
        summary.hasCheckinClosesAt() ? toInstant(summary.getCheckinClosesAt()) : null);
  }

  private UUID parseRequiredUuid(String raw, String fieldName) {
    try {
      return UUID.fromString(raw);
    } catch (IllegalArgumentException ex) {
      log.error("Catalog returned malformed {} in gRPC response", fieldName);
      throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
    }
  }

  private UUID parseOptionalUuid(String raw, String fieldName) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    return parseRequiredUuid(raw, fieldName);
  }

  private UUID tryParseUuid(String raw, String fieldName) {
    if (raw == null || raw.isBlank()) {
      return null;
    }
    try {
      return UUID.fromString(raw);
    } catch (IllegalArgumentException ex) {
      log.warn("Catalog returned malformed {} in gRPC summary response", fieldName);
      return null;
    }
  }

  private static Instant toInstant(Timestamp timestamp) {
    return Instant.ofEpochSecond(timestamp.getSeconds(), timestamp.getNanos());
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }
}
