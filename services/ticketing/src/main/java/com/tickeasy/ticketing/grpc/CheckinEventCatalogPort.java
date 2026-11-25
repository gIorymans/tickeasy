package com.tickeasy.ticketing.grpc;

import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Port for reading event and session metadata needed by check-in from Catalog. */
public interface CheckinEventCatalogPort {

  /** Returns the current schedule and parent event details of the session. */
  SessionSchedule getSession(UUID sessionId);

  /** Returns deduplicated undeleted events matching the given organizations and/or event IDs. */
  List<CheckinEventSummaryInfo> listCheckinEvents(
      Collection<UUID> organizationIds, Collection<UUID> eventIds);

  /** Returns ordered undeleted sessions of an event, or empty when the event does not exist. */
  Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId);
}
