package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.SelectEventSeatMapRequest;
import java.util.List;
import java.util.UUID;

/** Seat-map template choice of an event of the caller's organization. */
public interface EventSeatMapService {
  /**
   * Selects a template and gives every session its own snapshot of it. Selecting the template that
   * is already selected changes nothing, so a retried request is safe.
   *
   * @return the sessions with their new seat-map IDs, by start time
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing or reviewed, the
   *     template is missing or owned elsewhere, a session is no longer scheduled, or the event
   *     changed concurrently
   */
  List<EventSessionResponse> select(
      UUID organizationId, UUID actorId, UUID eventId, SelectEventSeatMapRequest request);
}
