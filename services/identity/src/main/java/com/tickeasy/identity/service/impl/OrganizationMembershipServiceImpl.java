package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.response.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.response.LeaveMembershipResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.repository.EventStaffAssignmentRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RolePermissionRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.OrganizationMembershipService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationMembershipServiceImpl implements OrganizationMembershipService {

  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final RoleRepository roleRepository;
  private final RolePermissionRepository rolePermissionRepository;
  private final EventStaffAssignmentRepository eventStaffAssignmentRepository;
  private final OrganizationMapper organizationMapper;

  @Override
  @Transactional(readOnly = true)
  public CurrentMembershipResponse getCurrentMembership(UUID accountId) {
    OrganizationMembership membership =
        organizationMembershipRepository
            .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
            .orElseThrow(
                () -> new ResourceNotFoundException("Active organization membership not found"));

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    Role role =
        roleRepository
            .findById(membership.getRoleId())
            .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));

    List<String> permissions =
        rolePermissionRepository.findByIdRoleId(role.getId()).stream()
            .map(rolePermission -> rolePermission.getId().getPermissionCode())
            .sorted()
            .toList();

    return organizationMapper.toCurrentMembershipResponse(
        membership, organization, role, permissions);
  }

  @Override
  @Transactional
  public LeaveMembershipResponse leaveCurrentOrganization(UUID accountId) {
    OrganizationMembership membership =
        organizationMembershipRepository
            .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));

    if (membership.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_CANNOT_LEAVE);
    }

    membership.setStatus(MembershipStatus.IN_ACTIVE);
    membership.setLeftAt(Instant.now());
    organizationMembershipRepository.save(membership);

    eventStaffAssignmentRepository.deleteByMembershipId(membership.getId());

    log.info("Account {} left organization {}", accountId, membership.getOrgId());
    return new LeaveMembershipResponse(true);
  }
}
