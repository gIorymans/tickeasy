package com.tickeasy.analytics.grpc;

import com.tickeasy.common.enums.UserRole;
import java.util.Set;
import java.util.UUID;

public interface OrganizationAccessPort {

  OrganizationAccess resolveAccess(UUID organizationId, UUID accountId);

  record OrganizationAccess(UserRole role, Set<UUID> assignedEventIds) {}
}
