package com.tickeasy.catalog.security;

import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Authorizes organization members against the current state held by Identity, because the role in
 * the access token may be stale. Services call it; controllers only gate the token role.
 */
@Component
@RequiredArgsConstructor
public class OrganizationAccessGuard {
  private final OrganizationEventAccessAdapter identity;

  /**
   * Resolves the actor's current membership in the organization.
   *
   * @throws ForbiddenException if the actor is not an active member with a known role
   */
  public Access requireMember(UUID organizationId, UUID actorId) {
    Access access = identity.resolve(organizationId, actorId);
    if (!access.isOrganizationMember()) {
      throw new ForbiddenException();
    }
    return access;
  }

  /**
   * Resolves the membership and requires a role that may change event content.
   *
   * @throws ForbiddenException if the actor may only read
   */
  public Access requireWriter(UUID organizationId, UUID actorId) {
    Access access = requireMember(organizationId, actorId);
    requireWriter(access);
    return access;
  }

  /**
   * Requires a role that may change event content.
   *
   * @throws ForbiddenException if the actor may only read
   */
  public void requireWriter(Access access) {
    if (!access.canWrite()) {
      throw new ForbiddenException();
    }
  }

  /**
   * Requires the organization manager role, for fee and settlement data.
   *
   * @throws ForbiddenException for any other role
   */
  public void requireManager(Access access) {
    if (!access.isOrganizationManager()) {
      throw new ForbiddenException();
    }
  }

  /**
   * Requires access to one event: the manager sees all events, others only assigned ones.
   *
   * @param write also require a role that may change event content
   * @throws ForbiddenException if the actor lacks the requested access
   */
  public void requireEventAccess(Access access, UUID eventId, boolean write) {
    if (write) {
      requireWriter(access);
    }
    if (!access.canAccessEvent(eventId)) {
      throw new ForbiddenException();
    }
  }
}
