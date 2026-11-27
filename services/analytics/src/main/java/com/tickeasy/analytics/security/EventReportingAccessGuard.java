package com.tickeasy.analytics.security;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.OrganizationAccessPort;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class EventReportingAccessGuard {

  private final OrganizationAccessPort organizationAccessPort;
  private final CatalogEventPort catalogEventPort;

  public CatalogEventPort.CatalogEventSessions requireEventAccess(
      UUID organizationId, UUID actorId, UUID eventId, Set<UserRole> allowedRoles) {
    OrganizationAccessPort.OrganizationAccess access =
        organizationAccessPort.resolveAccess(organizationId, actorId);
    UserRole role = access.role();
    if (role == null || !allowedRoles.contains(role)) {
      throw new ForbiddenException();
    }

    CatalogEventPort.CatalogEventSessions eventSessions =
        catalogEventPort.getEventSessions(eventId);
    if (eventSessions.organizationId() == null
        || !eventSessions.organizationId().equals(organizationId)) {
      throw new ForbiddenException();
    }

    if (role != UserRole.ORG_MANAGER && !access.assignedEventIds().contains(eventId)) {
      throw new ForbiddenException();
    }
    return eventSessions;
  }
}
