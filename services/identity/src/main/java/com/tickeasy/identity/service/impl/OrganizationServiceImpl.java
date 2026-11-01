package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.OrganizationService;
import java.time.Duration;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationServiceImpl implements OrganizationService {

  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final RoleRepository roleRepository;
  private final OrganizationMapper organizationMapper;
  private final ObjectStorageService objectStorageService;

  @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}")
  private Duration presignedUrlExpiry;

  @Override
  @Transactional(readOnly = true)
  public CurrentOrganizationResponse getCurrentOrganization(UUID accountId) {
    OrganizationMembership membership = getActiveMembership(accountId);

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    String logoUrl = resolveLogoUrl(organization.getLogoKey());
    return organizationMapper.toCurrentOrganizationResponse(organization, logoUrl);
  }

  @Override
  @Transactional
  public CurrentOrganizationResponse updateCurrentOrganization(
      UUID accountId, UpdateOrganizationProfileRequest request) {
    OrganizationMembership membership = getActiveMembership(accountId);
    assertOrgManager(membership);

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    organizationMapper.updateProfile(request, organization);
    Organization saved = organizationRepository.save(organization);

    String logoUrl = resolveLogoUrl(saved.getLogoKey());
    log.info("Updated profile for organization {} by account {}", saved.getId(), accountId);
    return organizationMapper.toCurrentOrganizationResponse(saved, logoUrl);
  }

  private OrganizationMembership getActiveMembership(UUID accountId) {
    return organizationMembershipRepository
        .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
        .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));
  }

  private void assertOrgManager(OrganizationMembership membership) {
    Role role =
        roleRepository
            .findById(membership.getRoleId())
            .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));
    if (!"ORG_MANAGER".equals(role.getCode())) {
      throw new ForbiddenException("Only ORG_MANAGER can update organization profile");
    }
  }

  private String resolveLogoUrl(String logoKey) {
    if (logoKey == null || logoKey.isBlank()) {
      return null;
    }
    return objectStorageService.createPresignedDownloadUrl(logoKey, presignedUrlExpiry);
  }
}
