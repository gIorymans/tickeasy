package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationMemberRoleRequest;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.RemoveOrganizationMemberResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.EventStaffAssignmentRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.OrganizationMemberService;
import com.tickeasy.identity.storage.AvatarStorage;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Rules of account-authorization-business.md 5.3 and the staff rows of the matrix in 6.2. */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationMemberServiceImpl implements OrganizationMemberService {

  private static final String ORG_MANAGER = "ORG_MANAGER";

  private final OrganizationMembershipRepository membershipRepository;
  private final RoleRepository roleRepository;
  private final AccountRepository accountRepository;
  private final EventStaffAssignmentRepository eventStaffAssignmentRepository;
  private final OrganizationMapper organizationMapper;
  private final AvatarStorage avatarStorage;

  @Override
  @Transactional
  public OrganizationMemberResponse changeMemberRole(
      UUID accountId, UUID memberId, UpdateOrganizationMemberRoleRequest request) {
    OrganizationMembership caller = getManagerMembership(accountId);
    OrganizationMembership target = lockManageableMember(caller, memberId);
    Role currentRole = getRole(target.getRoleId());

    // Demoting a manager is reserved to the representative, like removing one.
    if (ORG_MANAGER.equals(currentRole.getCode()) && !caller.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }

    Role newRole =
        roleRepository
            .findByCode(request.roleCode())
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_ROLE_CODE_INVALID));

    if (!newRole.getId().equals(currentRole.getId())) {
      target.setRoleId(newRole.getId());
      membershipRepository.save(target);
      // Managers cover every event, so per-event assignments no longer apply.
      if (ORG_MANAGER.equals(newRole.getCode())) {
        eventStaffAssignmentRepository.deleteByMembershipId(target.getId());
      }
      log.info(
          "Membership {} in organization {} changed role from {} to {}",
          target.getId(),
          target.getOrgId(),
          currentRole.getCode(),
          newRole.getCode());
    }

    Account account =
        accountRepository
            .findById(target.getAccountId())
            .orElseThrow(() -> new ResourceNotFoundException("Member account not found"));
    String avatarUrl = avatarStorage.createDownloadUrl(account.getAvatarKey());
    return organizationMapper.toOrganizationMemberResponse(target, account, newRole, avatarUrl);
  }

  @Override
  @Transactional
  public RemoveOrganizationMemberResponse removeMember(UUID accountId, UUID memberId) {
    OrganizationMembership caller = getManagerMembership(accountId);
    OrganizationMembership target = lockManageableMember(caller, memberId);
    Role currentRole = getRole(target.getRoleId());

    if (ORG_MANAGER.equals(currentRole.getCode()) && !caller.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }

    Instant leftAt = Instant.now();
    target.setStatus(MembershipStatus.IN_ACTIVE);
    target.setLeftAt(leftAt);
    membershipRepository.save(target);
    // Data the member created stays with the organization; only access is withdrawn.
    eventStaffAssignmentRepository.deleteByMembershipId(target.getId());

    log.info(
        "Membership {} removed from organization {} by account {}",
        target.getId(),
        target.getOrgId(),
        accountId);
    return new RemoveOrganizationMemberResponse(target.getId(), leftAt);
  }

  private OrganizationMembership getManagerMembership(UUID accountId) {
    OrganizationMembership membership =
        membershipRepository
            .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));
    Role role = getRole(membership.getRoleId());
    if (!ORG_MANAGER.equals(role.getCode())) {
      throw new ForbiddenException("Only ORG_MANAGER can manage organization members");
    }
    return membership;
  }

  /**
   * Locks an active member of the caller's organization that the caller may manage. Members of
   * other organizations are reported as not found so their existence is not revealed.
   */
  private OrganizationMembership lockManageableMember(
      OrganizationMembership caller, UUID memberId) {
    OrganizationMembership target =
        membershipRepository
            .findByIdForUpdate(memberId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_MEMBER_NOT_FOUND));
    boolean sameOrganization = caller.getOrgId().equals(target.getOrgId());
    if (!sameOrganization || target.getStatus() != MembershipStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ORG_MEMBER_NOT_FOUND);
    }
    if (target.getId().equals(caller.getId())) {
      throw new BusinessException(ErrorCode.ORG_MEMBER_SELF_MANAGEMENT_FORBIDDEN);
    }
    if (target.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_MEMBER_REPRESENTATIVE_PROTECTED);
    }
    return target;
  }

  private Role getRole(UUID roleId) {
    return roleRepository
        .findById(roleId)
        .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));
  }
}
