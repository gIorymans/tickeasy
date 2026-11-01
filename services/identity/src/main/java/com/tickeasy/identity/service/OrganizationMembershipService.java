package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.response.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.response.LeaveMembershipResponse;
import java.util.UUID;

public interface OrganizationMembershipService {

  CurrentMembershipResponse getCurrentMembership(UUID accountId);

  LeaveMembershipResponse leaveCurrentOrganization(UUID accountId);
}
