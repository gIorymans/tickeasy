package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.UpdateOrganizationMemberRoleRequest;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.RemoveOrganizationMemberResponse;
import java.util.List;
import java.util.UUID;

/** Member list, role changes and removals within the caller's organization. */
public interface OrganizationMemberService {

  List<OrganizationMemberResponse> listMembers(UUID accountId);

  OrganizationMemberResponse changeMemberRole(
      UUID accountId, UUID memberId, UpdateOrganizationMemberRoleRequest request);

  RemoveOrganizationMemberResponse removeMember(UUID accountId, UUID memberId);
}
