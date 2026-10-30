package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import com.tickeasy.common.exception.ErrorCode;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Loads one event of the actor's organization after checking the actor's current access to it, so a
 * foreign event is indistinguishable from a missing one and a non-member never reaches the data.
 */
@Component
@RequiredArgsConstructor
public class EventAccessLoader {
  private final EventRepository events;
  private final OrganizationAccessGuard guard;

  /**
   * Returns the undeleted event.
   *
   * @param write also require a role that may change event content
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor lacks that access
   * @throws EventException if the event is not in the organization
   */
  public Event load(UUID organizationId, UUID actorId, UUID eventId, boolean write) {
    Access access = guard.requireMember(organizationId, actorId);
    Event event =
        events
            .findByIdAndOrgIdAndDeletedAtIsNull(eventId, organizationId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
    guard.requireEventAccess(access, event.getId(), write);
    return event;
  }

  /** Loads the event and requires the actor's current role to be organization manager. */
  public Event loadForManager(UUID organizationId, UUID actorId, UUID eventId) {
    Access access = guard.requireMember(organizationId, actorId);
    guard.requireManager(access);
    return events
        .findByIdAndOrgIdAndDeletedAtIsNull(eventId, organizationId)
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
  }
}
