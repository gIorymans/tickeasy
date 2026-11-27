package com.tickeasy.ticketing.grpc;

import com.tickeasy.ticketing.model.dto.OrganizationAccess;
import java.util.UUID;

public interface OrganizationAccessPort {

  OrganizationAccess resolveAccess(UUID organizationId, UUID accountId);
}
