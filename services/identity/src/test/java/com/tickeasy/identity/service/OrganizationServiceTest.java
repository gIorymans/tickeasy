package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.model.mapper.OrganizationMapperImpl;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.OrganizationServiceImpl;
import com.tickeasy.identity.storage.NoOpObjectStorageService;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationServiceTest {

  private final Map<UUID, OrganizationMembership> membershipsById = new HashMap<>();
  private final Map<UUID, Organization> orgsById = new HashMap<>();
  private final Map<UUID, Role> rolesById = new HashMap<>();

  private OrganizationMembershipRepository membershipRepository;
  private OrganizationRepository organizationRepository;
  private RoleRepository roleRepository;
  private ObjectStorageService objectStorageService;

  private OrganizationService organizationService;

  @BeforeEach
  void setUp() {
    membershipsById.clear();
    orgsById.clear();
    rolesById.clear();

    membershipRepository =
        (OrganizationMembershipRepository)
            Proxy.newProxyInstance(
                OrganizationMembershipRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationMembershipRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("findFirstByAccountIdAndStatus".equals(name)) {
                    UUID accountId = (UUID) args[0];
                    MembershipStatus status = (MembershipStatus) args[1];
                    return membershipsById.values().stream()
                        .filter(m -> accountId.equals(m.getAccountId()) && status == m.getStatus())
                        .findFirst();
                  }
                  return null;
                });

    organizationRepository =
        (OrganizationRepository)
            Proxy.newProxyInstance(
                OrganizationRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("findById".equals(name)) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(orgsById.get(id));
                  }
                  if ("save".equals(name)) {
                    Organization org = (Organization) args[0];
                    if (org.getId() == null) {
                      org.setId(UUID.randomUUID());
                    }
                    orgsById.put(org.getId(), org);
                    return org;
                  }
                  return null;
                });

    roleRepository =
        (RoleRepository)
            Proxy.newProxyInstance(
                RoleRepository.class.getClassLoader(),
                new Class<?>[] {RoleRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(rolesById.get(id));
                  }
                  return null;
                });

    objectStorageService = new NoOpObjectStorageService();
    OrganizationMapper mapper = new OrganizationMapperImpl();

    organizationService =
        new OrganizationServiceImpl(
            membershipRepository,
            organizationRepository,
            roleRepository,
            mapper,
            objectStorageService);
  }

  @Test
  void getCurrentOrganization_validMember_returnsDetailsWithLogoUrl() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .displayName("ABC Entertainment")
            .logoKey("org-docs/logo.png")
            .description("Nhà tổ chức concert")
            .orgType(OrganizationType.BUSINESS)
            .contactEmail("contact@abc.vn")
            .contactPhone("0901234567")
            .status(OrganizationStatus.ACTIVE)
            .verificationStatus(VerificationStatus.APPROVED)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(UUID.randomUUID())
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    CurrentOrganizationResponse response = organizationService.getCurrentOrganization(accountId);

    assertThat(response.getId()).isEqualTo(orgId);
    assertThat(response.getDisplayName()).isEqualTo("ABC Entertainment");
    assertThat(response.getLogoKey()).isEqualTo("org-docs/logo.png");
    assertThat(response.getLogoUrl()).isEqualTo("noop://download/org-docs/logo.png");
    assertThat(response.getDescription()).isEqualTo("Nhà tổ chức concert");
    assertThat(response.getOrgType()).isEqualTo(OrganizationType.BUSINESS);
    assertThat(response.getContactEmail()).isEqualTo("contact@abc.vn");
    assertThat(response.getContactPhone()).isEqualTo("0901234567");
    assertThat(response.getStatus()).isEqualTo(OrganizationStatus.ACTIVE);
    assertThat(response.getVerificationStatus()).isEqualTo(VerificationStatus.APPROVED);
  }

  @Test
  void getCurrentOrganization_notMember_throwsOrgNotMember() {
    UUID accountId = UUID.randomUUID();

    assertThatThrownBy(() -> organizationService.getCurrentOrganization(accountId))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_NOT_MEMBER));
  }

  @Test
  void updateCurrentOrganization_orgManager_updatesProfileAndReturnsUpdatedDetails() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .displayName("ABC Entertainment")
            .description("Mô tả cũ")
            .orgType(OrganizationType.BUSINESS)
            .status(OrganizationStatus.ACTIVE)
            .verificationStatus(VerificationStatus.APPROVED)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role =
        Role.builder()
            .id(roleId)
            .code("ORG_MANAGER")
            .name("Quản lý tổ chức")
            .scope(RoleScope.ORGANIZATION)
            .build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    UpdateOrganizationProfileRequest request = new UpdateOrganizationProfileRequest();
    request.setDisplayName("ABC Live Entertainment");
    request.setLogoKey("org-docs/new-logo.png");
    request.setDescription("Nhà tổ chức concert hàng đầu");
    request.setContactEmail("info@abc.vn");
    request.setContactPhone("0909999999");

    CurrentOrganizationResponse response =
        organizationService.updateCurrentOrganization(accountId, request);

    assertThat(response.getDisplayName()).isEqualTo("ABC Live Entertainment");
    assertThat(response.getLogoKey()).isEqualTo("org-docs/new-logo.png");
    assertThat(response.getDescription()).isEqualTo("Nhà tổ chức concert hàng đầu");
    assertThat(response.getContactEmail()).isEqualTo("info@abc.vn");
    assertThat(response.getContactPhone()).isEqualTo("0909999999");

    assertThat(org.getDisplayName()).isEqualTo("ABC Live Entertainment");
    assertThat(org.getLogoKey()).isEqualTo("org-docs/new-logo.png");
  }

  @Test
  void updateCurrentOrganization_notOrgManager_throwsForbiddenException() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .displayName("ABC Entertainment")
            .status(OrganizationStatus.ACTIVE)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role =
        Role.builder()
            .id(roleId)
            .code("EVENT_STAFF")
            .name("Nhân viên sự kiện")
            .scope(RoleScope.ORGANIZATION)
            .build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    UpdateOrganizationProfileRequest request = new UpdateOrganizationProfileRequest();
    request.setDisplayName("New Name");

    assertThatThrownBy(() -> organizationService.updateCurrentOrganization(accountId, request))
        .isInstanceOf(ForbiddenException.class)
        .hasMessage("Only ORG_MANAGER can update organization profile");
  }

  @Test
  void updateCurrentOrganization_notMember_throwsOrgNotMember() {
    UUID accountId = UUID.randomUUID();
    UpdateOrganizationProfileRequest request = new UpdateOrganizationProfileRequest();
    request.setDisplayName("New Name");

    assertThatThrownBy(() -> organizationService.updateCurrentOrganization(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_NOT_MEMBER));
  }
}
