package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.ReplaceCustomZonesRequest;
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

  /**
   * Removes the selected template and the session snapshots, for an event sold without a seat map.
   * Clearing an event without a template changes nothing, so a retried request is safe.
   *
   * @return the sessions without seat maps, by start time
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException as {@link #select}
   */
  List<EventSessionResponse> clear(UUID organizationId, UUID actorId, UUID eventId);

  /**
   * Replaces the general admission zones of the event itself. A zone with the ID of a template zone
   * overrides it for this event only; the shared template stays unchanged.
   *
   * @return the stored zones
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing or reviewed, an
   *     ID repeats, or the event changed concurrently
   */
  List<EventResponse.CustomZone> replaceCustomZones(
      UUID organizationId, UUID actorId, UUID eventId, ReplaceCustomZonesRequest request);
}
