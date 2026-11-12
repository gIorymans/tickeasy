package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.model.dto.response.PlatformStaffResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.PlatformStaffRole;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.entity.RolePermission;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RolePermissionRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.PlatformStaffService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Platform staff are accounts holding a PLATFORM-scope role (business rule 7.1). */
@Service
@RequiredArgsConstructor
public class PlatformStaffServiceImpl implements PlatformStaffService {

  private final AccountRepository accountRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final RoleRepository roleRepository;
  private final RolePermissionRepository rolePermissionRepository;

  @Override
  @Transactional(readOnly = true)
  public PlatformStaffResponse getCurrentStaff(UUID accountId) {
    Account account = findActiveAccount(accountId);
    List<StaffRole> staffRoles = loadPlatformRoles(accountId);
    if (staffRoles.isEmpty()) {
      throw new BusinessException(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED);
    }

    List<UUID> roleIds = new ArrayList<>();
    List<PlatformStaffResponse.Role> roles = new ArrayList<>();
    for (StaffRole staffRole : staffRoles) {
      roleIds.add(staffRole.role().getId());
      roles.add(
          new PlatformStaffResponse.Role(
              staffRole.role().getCode(), staffRole.role().getName(), staffRole.assignedAt()));
    }

    TreeSet<String> permissions = new TreeSet<>();
    for (RolePermission rolePermission : rolePermissionRepository.findByIdRoleIdIn(roleIds)) {
      permissions.add(rolePermission.getId().getPermissionCode());
    }

    return new PlatformStaffResponse(
        account.getId(),
        account.getEmail(),
        account.getDisplayName(),
        account.getFullName(),
        roles,
        List.copyOf(permissions));
  }

  @Override
  @Transactional(readOnly = true)
  public Account requireActiveStaff(UUID accountId) {
    Account account = findActiveAccount(accountId);
    if (loadPlatformRoles(accountId).isEmpty()) {
      throw new BusinessException(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED);
    }
    return account;
  }

  @Override
  @Transactional(readOnly = true)
  public boolean isActiveStaff(UUID accountId) {
    boolean activeAccount =
        accountRepository
            .findById(accountId)
            .filter(account -> account.getStatus() == AccountStatus.ACTIVE)
            .isPresent();
    return activeAccount && !loadPlatformRoles(accountId).isEmpty();
  }

  /** Locked, inactive or deleted staff lose admin access even if the role row remains. */
  private Account findActiveAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .filter(account -> account.getStatus() == AccountStatus.ACTIVE)
        .orElseThrow(() -> new BusinessException(ErrorCode.IDENTITY_PLATFORM_STAFF_REQUIRED));
  }

  /** Platform roles of the account, oldest assignment first. */
  private List<StaffRole> loadPlatformRoles(UUID accountId) {
    List<PlatformStaffRole> assignments = platformStaffRoleRepository.findByIdAccountId(accountId);
    if (assignments.isEmpty()) {
      return List.of();
    }

    Map<UUID, Instant> assignedAtByRoleId = new HashMap<>();
    for (PlatformStaffRole assignment : assignments) {
      assignedAtByRoleId.put(assignment.getId().getRoleId(), assignment.getAssignedAt());
    }

    List<StaffRole> staffRoles = new ArrayList<>();
    for (Role role : roleRepository.findAllById(assignedAtByRoleId.keySet())) {
      if (role.getScope() == RoleScope.PLATFORM) {
        staffRoles.add(new StaffRole(role, assignedAtByRoleId.get(role.getId())));
      }
    }
    staffRoles.sort(Comparator.comparing(StaffRole::assignedAt));
    return staffRoles;
  }

  private record StaffRole(Role role, Instant assignedAt) {}
}
