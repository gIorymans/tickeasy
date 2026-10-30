package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreateEventSessionRequest;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventSessionRequest;
import java.util.List;
import java.util.UUID;

/**
 * Sessions of an event of the caller's organization. Schedules change only while the event has
 * never been approved; afterwards changes go through review and refund workflows.
 */
public interface EventSessionService {
  /**
   * Lists the undeleted sessions by start time.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor cannot read the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing
   */
  List<EventSessionResponse> list(UUID organizationId, UUID actorId, UUID eventId);

  /**
   * Adds a scheduled session and, when the event has selected a seat-map template, gives it its own
   * snapshot of that template.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing, reviewed, or
   *     changed concurrently, or the schedule is inconsistent
   */
  EventSessionResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateEventSessionRequest request);

  /**
   * Changes the supplied instants of a scheduled session.
   *
   * @param sessionId 24-hex ObjectId, already validated by the web layer
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event or session is missing, the
   *     event is reviewed, the session is not scheduled, or the merged schedule is inconsistent
   */
  EventSessionResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String sessionId,
      PatchEventSessionRequest request);

  /**
   * Soft deletes a scheduled session; its seat snapshot stays for audit and no ticket is cancelled.
   *
   * @param sessionId 24-hex ObjectId, already validated by the web layer
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event or session is missing, the
   *     event is reviewed, or the session is not scheduled
   */
  void delete(UUID organizationId, UUID actorId, UUID eventId, String sessionId);
}
