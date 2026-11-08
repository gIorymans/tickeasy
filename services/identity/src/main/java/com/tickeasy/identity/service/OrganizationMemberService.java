package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.UpdateOrganizationMemberRoleRequest;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.RemoveOrganizationMemberResponse;
import java.util.UUID;

/** Role changes and removals performed by managers on other members of their organization. */
public interface OrganizationMemberService {

  OrganizationMemberResponse changeMemberRole(
      UUID accountId, UUID memberId, UpdateOrganizationMemberRoleRequest request);

  RemoveOrganizationMemberResponse removeMember(UUID accountId, UUID memberId);
}
