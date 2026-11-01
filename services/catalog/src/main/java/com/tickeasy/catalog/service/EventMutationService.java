package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventRequest;
import java.util.UUID;

/** Changes the content of an event of the caller's organization. */
public interface EventMutationService {
  /**
   * Replaces the supplied content fields. An event that was ever approved keeps its name, venue,
   * category and rules until a reviewed change request is approved; description and FAQs change
   * immediately.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing, its state does
   *     not allow content edits, important fields need review, the category is invalid, or the
   *     event changed concurrently
   */
  EventResponse patch(UUID organizationId, UUID actorId, UUID eventId, PatchEventRequest request);

  /**
   * Soft deletes a draft that was never submitted or approved; its child documents stay for audit.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing, not a pristine
   *     draft, or changed concurrently
   */
  void delete(UUID organizationId, UUID actorId, UUID eventId);
}
