package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.LeaveMembershipResponse;
import java.util.UUID;

public interface OrganizationMembershipService {

  CurrentMembershipResponse getCurrentMembership(UUID accountId);

  LeaveMembershipResponse leaveCurrentOrganization(UUID accountId);
}
