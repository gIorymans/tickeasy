package com.tickeasy.analytics.grpc;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface OrganizationDirectoryPort {
  Map<UUID, String> findDisplayNames(Collection<UUID> organizationIds);
}
