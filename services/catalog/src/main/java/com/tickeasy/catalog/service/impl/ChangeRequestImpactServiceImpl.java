package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.BookingRefundImpactAdapter;
import com.tickeasy.catalog.grpc.BookingRefundImpactAdapter.SessionSales;
import com.tickeasy.catalog.model.dto.event.ChangeRequestImpactResponse;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.repository.EventChangeRequestRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.ChangeRequestImpactService;
import com.tickeasy.common.exception.ErrorCode;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class ChangeRequestImpactServiceImpl implements ChangeRequestImpactService {

  private static final String SESSION_ID = "sessionId";

  private final EventChangeRequestRepository changeRequests;
  private final EventSessionRepository eventSessions;
  private final BookingRefundImpactAdapter booking;
  private final ObjectMapper objectMapper;

  @Override
  public ChangeRequestImpactResponse getImpact(String requestId) {
    EventChangeRequest request =
        ObjectId.isValid(requestId)
            ? changeRequests.findById(new ObjectId(requestId)).orElse(null)
            : null;
    if (request == null) {
      throw new EventException(ErrorCode.CATALOG_CHANGE_REQUEST_NOT_FOUND);
    }
    List<EventSession> affected = affectedSessions(request);
    if (affected.isEmpty()) {
      return new ChangeRequestImpactResponse(0, 0, List.of());
    }
    Map<String, SessionSales> sales =
        booking.findSessionSales(
            request.getEventId(), affected.stream().map(EventSession::getId).toList());
    List<ChangeRequestImpactResponse.SessionImpact> sessions =
        affected.stream()
            .map(
                session -> {
                  SessionSales sold = sales.getOrDefault(session.getId(), SessionSales.EMPTY);
                  return new ChangeRequestImpactResponse.SessionImpact(
                      session.getId(),
                      session.getSessionNo(),
                      session.getStartsAt(),
                      sold.orderCount(),
                      sold.ticketCount());
                })
            .toList();
    return new ChangeRequestImpactResponse(
        sessions.stream().mapToLong(ChangeRequestImpactResponse.SessionImpact::orderCount).sum(),
        sessions.stream().mapToLong(ChangeRequestImpactResponse.SessionImpact::ticketCount).sum(),
        sessions);
  }

  private List<EventSession> affectedSessions(EventChangeRequest request) {
    Map<String, EventChangeRequest.FieldDiff> changes =
        request.getRequestedChanges() == null ? Map.of() : request.getRequestedChanges();
    boolean wholeEvent = changes.containsKey("name") || changes.containsKey("venue");
    if (!wholeEvent && !changes.containsKey("sessions")) {
      return List.of();
    }
    List<EventSession> all =
        eventSessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
            request.getEventId());
    if (wholeEvent) {
      return all;
    }
    Set<String> changed = changedSessionIds(changes.get("sessions"));
    return all.stream().filter(session -> changed.contains(session.getId())).toList();
  }

  /** A schedule diff lists every submitted session, so only the entries that differ count. */
  private Set<String> changedSessionIds(EventChangeRequest.FieldDiff diff) {
    Map<String, JsonNode> before = new HashMap<>();
    for (JsonNode item : objectMapper.valueToTree(diff.getOldValue())) {
      before.put(item.path(SESSION_ID).asText(), item);
    }
    Set<String> changed = new HashSet<>();
    for (JsonNode item : objectMapper.valueToTree(diff.getNewValue())) {
      String id = item.path(SESSION_ID).asText();
      if (!item.equals(before.get(id))) {
        changed.add(id);
      }
    }
    return changed;
  }
}
