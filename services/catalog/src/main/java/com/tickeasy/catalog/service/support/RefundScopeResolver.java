package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Expands a refund scope into the sessions it covers. Sessions are returned sorted by id so that
 * concurrent requests claim them in the same order.
 */
@Component
@RequiredArgsConstructor
public class RefundScopeResolver {

  private final EventSessionRepository sessions;

  /** Every undeleted session of the event. */
  public List<EventSession> allSessions(UUID eventId) {
    List<EventSession> found =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(eventId);
    if (found.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_NO_SESSION);
    }
    return sortById(found);
  }

  /**
   * The requested sessions of the event.
   *
   * @throws EventException {@code CATALOG_REFUND_REQUEST_SCOPE_INVALID} for an empty or repeated
   *     list, {@code CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND} for a foreign or deleted session
   */
  public List<EventSession> selectedSessions(UUID eventId, List<String> sessionIds) {
    if (sessionIds == null || sessionIds.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SCOPE_INVALID);
    }
    Set<String> distinct = new HashSet<>();
    for (String sessionId : sessionIds) {
      // Session ids are stored lowercase; an uppercase duplicate is still a duplicate.
      if (!distinct.add(sessionId.toLowerCase())) {
        throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SCOPE_INVALID);
      }
    }
    Map<String, EventSession> byId =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(eventId).stream()
            .collect(Collectors.toMap(EventSession::getId, Function.identity()));
    if (!byId.keySet().containsAll(distinct)) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND);
    }
    return sortById(distinct.stream().map(byId::get).toList());
  }

  private static List<EventSession> sortById(List<EventSession> list) {
    return list.stream().sorted(Comparator.comparing(EventSession::getId)).toList();
  }
}
