package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSummaryResponse;
import com.tickeasy.catalog.model.dto.event.ListEventsRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

/** Reads and creates the events of the caller's organization. */
public interface EventService {
  /**
   * Lists undeleted events of the organization, newest first.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor is not an active member
   */
  PageResponse<EventSummaryResponse> list(
      UUID organizationId, UUID actorId, ListEventsRequest request);

  /**
   * Creates an unpublished draft and registers the actor as its creator in Identity.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write events
   * @throws com.tickeasy.catalog.exception.EventException if the category is missing or inactive
   */
  EventResponse create(UUID organizationId, UUID actorId, CreateEventRequest request);

  /**
   * Reads one event visible to the actor: all events for the organization manager, assigned events
   * for other members.
   *
   * @throws com.tickeasy.catalog.exception.EventException if the event is not in the organization
   * @throws com.tickeasy.common.exception.ForbiddenException if the event is not accessible
   */
  EventResponse get(UUID organizationId, UUID actorId, UUID eventId);
}
