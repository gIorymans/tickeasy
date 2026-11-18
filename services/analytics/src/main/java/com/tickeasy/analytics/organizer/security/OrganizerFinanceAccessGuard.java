package com.tickeasy.analytics.organizer.security;

import com.tickeasy.analytics.grpc.OrganizationAccessAdapter;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Settlements, fees and debts are visible to organization managers only. The role is checked
 * against Identity because the role in the access token may be stale.
 */
@Component
@RequiredArgsConstructor
public class OrganizerFinanceAccessGuard {
  private final OrganizationAccessAdapter identity;

  /**
   * @throws ForbiddenException if the actor is not currently an organization manager
   */
  public void requireManager(UUID organizationId, UUID actorId) {
    if (identity.resolveRole(organizationId, actorId) != UserRole.ORG_MANAGER) {
      throw new ForbiddenException();
    }
  }
}
