package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.request.ChangePasswordRequest;
import com.tickeasy.identity.model.dto.request.UpdateAccountRequest;
import com.tickeasy.identity.model.dto.response.AccountMembershipResponse;
import com.tickeasy.identity.model.dto.response.AccountResponse;
import com.tickeasy.identity.model.dto.response.AvatarResponse;
import com.tickeasy.identity.model.dto.response.DeleteAvatarResponse;
import com.tickeasy.identity.model.dto.response.PasswordUpdatedResponse;
import com.tickeasy.identity.model.dto.response.ProfileResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.mapper.AccountMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AccountProfileService;
import com.tickeasy.identity.service.RefreshTokenService;
import com.tickeasy.identity.storage.AvatarStorage;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class AccountProfileServiceImpl implements AccountProfileService {

  private static final String CUSTOMER_ROLE = "CUSTOMER";
  private static final String PLATFORM_ADMIN_ROLE = "PLATFORM_ADMIN";

  private final AccountRepository accountRepository;
  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final RoleRepository roleRepository;
  private final AccountMapper accountMapper;
  private final AvatarStorage avatarStorage;
  private final PasswordEncoder passwordEncoder;
  private final RefreshTokenService refreshTokenService;

  @Override
  @Transactional(readOnly = true)
  public AccountResponse getAccount(UUID accountId) {
    return toAccountResponse(requireAccount(accountId));
  }

  @Override
  @Transactional
  public AccountResponse updateAccount(UUID accountId, UpdateAccountRequest request) {
    Account account = requireAccount(accountId);
    accountMapper.updateAccount(request, account);
    return toAccountResponse(account);
  }

  @Override
  @Transactional(readOnly = true)
  public ProfileResponse getProfile(UUID accountId) {
    return toProfileResponse(requireAccount(accountId));
  }

  @Override
  @Transactional
  public ProfileResponse updateProfile(UUID accountId, UpdateAccountRequest request) {
    Account account = requireAccount(accountId);
    accountMapper.updateAccount(request, account);
    return toProfileResponse(account);
  }

  @Override
  @Transactional
  public AvatarResponse replaceAvatar(UUID accountId, MultipartFile file) {
    Account account = requireAccount(accountId);
    String previousAvatarKey = account.getAvatarKey();
    String avatarKey = avatarStorage.upload(accountId, file);
    try {
      String avatarUrl = avatarStorage.createDownloadUrl(avatarKey);
      account.setAvatarKey(avatarKey);
      accountRepository.saveAndFlush(account);

      if (previousAvatarKey != null) {
        avatarStorage.deleteQuietly(previousAvatarKey);
      }
      return AvatarResponse.builder().avatarKey(avatarKey).avatarUrl(avatarUrl).build();
    } catch (RuntimeException exception) {
      account.setAvatarKey(previousAvatarKey);
      avatarStorage.deleteQuietly(avatarKey);
      throw exception;
    }
  }

  @Override
  @Transactional
  public DeleteAvatarResponse deleteAvatar(UUID accountId) {
    Account account = requireAccount(accountId);
    if (account.getAvatarKey() != null) {
      avatarStorage.delete(account.getAvatarKey());
      account.setAvatarKey(null);
    }
    return DeleteAvatarResponse.builder().deleted(true).build();
  }

  @Override
  @Transactional
  public PasswordUpdatedResponse changePassword(UUID accountId, ChangePasswordRequest request) {
    Account account = requireAccount(accountId);
    if (account.getPasswordHash() != null
        && (request.getCurrentPassword() == null
            || !passwordEncoder.matches(request.getCurrentPassword(), account.getPasswordHash()))) {
      throw new BusinessException(ErrorCode.ACCOUNT_CURRENT_PASSWORD_INCORRECT);
    }

    account.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
    accountRepository.saveAndFlush(account);
    refreshTokenService.revokeAll(accountId);
    return PasswordUpdatedResponse.builder().passwordUpdated(true).build();
  }

  private Account requireAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
  }

  private AccountResponse toAccountResponse(Account account) {
    Optional<OrganizationMembership> activeMembership = findActiveMembership(account.getId());
    AccountMembershipResponse membership =
        activeMembership.map(this::toMembershipResponse).orElse(null);
    return accountMapper.toAccountResponse(
        account,
        resolveRoles(account.getId(), activeMembership),
        membership,
        avatarStorage.createDownloadUrl(account.getAvatarKey()));
  }

  private ProfileResponse toProfileResponse(Account account) {
    return accountMapper.toProfileResponse(
        account, avatarStorage.createDownloadUrl(account.getAvatarKey()));
  }

  private Optional<OrganizationMembership> findActiveMembership(UUID accountId) {
    return organizationMembershipRepository.findByAccountId(accountId).stream()
        .filter(membership -> membership.getStatus() == MembershipStatus.ACTIVE)
        .findFirst();
  }

  private List<String> resolveRoles(
      UUID accountId, Optional<OrganizationMembership> activeMembership) {
    List<String> roles = new ArrayList<>();
    roles.add(CUSTOMER_ROLE);
    if (!platformStaffRoleRepository.findByIdAccountId(accountId).isEmpty()) {
      roles.add(PLATFORM_ADMIN_ROLE);
    }
    activeMembership
        .map(OrganizationMembership::getRoleId)
        .flatMap(roleRepository::findById)
        .map(Role::getCode)
        .filter(roleCode -> !roles.contains(roleCode))
        .ifPresent(roles::add);
    return roles;
  }

  private AccountMembershipResponse toMembershipResponse(OrganizationMembership membership) {
    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
    Role role =
        roleRepository
            .findById(membership.getRoleId())
            .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));
    return accountMapper.toMembershipResponse(membership, organization, role);
  }
}
