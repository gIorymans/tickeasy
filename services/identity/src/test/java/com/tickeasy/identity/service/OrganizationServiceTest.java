package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.CreateOrganizationChangeRequest;
import com.tickeasy.identity.model.dto.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.OrganizationChangeRequestResponse;
import com.tickeasy.identity.model.dto.OrganizationDocumentDownloadResponse;
import com.tickeasy.identity.model.dto.OrganizationLegalProfileResponse;
import com.tickeasy.identity.model.dto.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.model.mapper.OrganizationMapperImpl;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import com.tickeasy.identity.service.impl.OrganizationServiceImpl;
import com.tickeasy.identity.storage.NoOpObjectStorageService;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationServiceTest {

  private static final String TEST_AES_KEY = Base64.getEncoder().encodeToString(new byte[32]);

  private final Map<UUID, OrganizationMembership> membershipsById = new HashMap<>();
  private final Map<UUID, Organization> orgsById = new HashMap<>();
  private final Map<UUID, Role> rolesById = new HashMap<>();
  private final Map<UUID, OrganizationChangeRequest> changeRequestsById = new HashMap<>();

  private OrganizationMembershipRepository membershipRepository;
  private OrganizationRepository organizationRepository;
  private OrganizationChangeRequestRepository changeRequestRepository;
  private RoleRepository roleRepository;
  private PlatformStaffRoleRepository platformStaffRoleRepository;
  private ObjectStorageService objectStorageService;
  private AesGcmEncryptionService encryptionService;
  private StepUpVerificationService stepUpVerificationService;

  private OrganizationService organizationService;

  @BeforeEach
  void setUp() {
    membershipsById.clear();
    orgsById.clear();
    rolesById.clear();
    changeRequestsById.clear();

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

    changeRequestRepository =
        (OrganizationChangeRequestRepository)
            Proxy.newProxyInstance(
                OrganizationChangeRequestRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationChangeRequestRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("save".equals(name)) {
                    OrganizationChangeRequest req = (OrganizationChangeRequest) args[0];
                    if (req.getId() == null) {
                      req.setId(UUID.randomUUID());
                    }
                    if (req.getCreatedAt() == null) {
                      req.setCreatedAt(Instant.now());
                    }
                    changeRequestsById.put(req.getId(), req);
                    return req;
                  }
                  if ("findByOrgIdAndRequestTypeOrderByCreatedAtDesc".equals(name)) {
                    UUID orgId = (UUID) args[0];
                    ChangeRequestType type = (ChangeRequestType) args[1];
                    List<OrganizationChangeRequest> list =
                        new ArrayList<>(
                            changeRequestsById.values().stream()
                                .filter(
                                    r -> orgId.equals(r.getOrgId()) && type == r.getRequestType())
                                .toList());
                    list.sort(
                        Comparator.comparing(OrganizationChangeRequest::getCreatedAt).reversed());
                    return list;
                  }
                  if ("existsByOrgIdAndRequestTypeAndStatusIn".equals(name)) {
                    UUID orgId = (UUID) args[0];
                    ChangeRequestType type = (ChangeRequestType) args[1];
                    @SuppressWarnings("unchecked")
                    Collection<ChangeRequestStatus> statuses =
                        (Collection<ChangeRequestStatus>) args[2];
                    return changeRequestsById.values().stream()
                        .anyMatch(
                            r ->
                                orgId.equals(r.getOrgId())
                                    && type == r.getRequestType()
                                    && statuses.contains(r.getStatus()));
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

    platformStaffRoleRepository =
        (PlatformStaffRoleRepository)
            Proxy.newProxyInstance(
                PlatformStaffRoleRepository.class.getClassLoader(),
                new Class<?>[] {PlatformStaffRoleRepository.class},
                (proxy, method, args) -> {
                  if ("findByIdAccountId".equals(method.getName())) {
                    return Collections.emptyList();
                  }
                  return null;
                });

    objectStorageService = new NoOpObjectStorageService();
    encryptionService = new AesGcmEncryptionService(TEST_AES_KEY);

    stepUpVerificationService =
        (StepUpVerificationService)
            Proxy.newProxyInstance(
                StepUpVerificationService.class.getClassLoader(),
                new Class<?>[] {StepUpVerificationService.class},
                (proxy, method, args) -> {
                  if ("consumeToken".equals(method.getName())) {
                    String token = (String) args[2];
                    if (token == null || token.isBlank() || "invalid-token".equals(token)) {
                      throw new BusinessException(ErrorCode.ACCOUNT_STEPUP_REQUIRED);
                    }
                    return null;
                  }
                  return null;
                });

    OrganizationMapper mapper = new OrganizationMapperImpl();

    organizationService =
        new OrganizationServiceImpl(
            membershipRepository,
            organizationRepository,
            changeRequestRepository,
            roleRepository,
            platformStaffRoleRepository,
            mapper,
            objectStorageService,
            encryptionService,
            stepUpVerificationService);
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

  @Test
  void getLegalProfile_representative_returnsDecryptedIdCardAndBankAccount() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .orgType(OrganizationType.BUSINESS)
            .legalName("Công ty TNHH ABC")
            .taxCode("0101234567")
            .address("123 Nguyễn Huệ")
            .cityCode("SG")
            .legalRepresentativeName("Nguyen Van A")
            .idCardNumberEnc(encryptionService.encrypt("012345678901"))
            .idCardFrontKey("org-docs/id-front.jpg")
            .idCardBackKey("org-docs/id-back.jpg")
            .businessLicenseKey("org-docs/license.pdf")
            .bankCode("VCB")
            .bankName("Vietcombank")
            .bankAccountNoEnc(encryptionService.encrypt("1234567890"))
            .bankAccountHolder("CONG TY TNHH ABC")
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").scope(RoleScope.ORGANIZATION).build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationLegalProfileResponse response = organizationService.getLegalProfile(accountId);

    assertThat(response.organizationId()).isEqualTo(orgId);
    assertThat(response.legalName()).isEqualTo("Công ty TNHH ABC");
    assertThat(response.taxCode()).isEqualTo("0101234567");
    assertThat(response.idCardNumber()).isEqualTo("012345678901");
    assertThat(response.bankAccountNo()).isEqualTo("1234567890");
    assertThat(response.idCardFrontKey()).isEqualTo("org-docs/id-front.jpg");
  }

  @Test
  void getLegalProfile_regularOrgManager_returnsMaskedSensitiveFields() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .orgType(OrganizationType.BUSINESS)
            .legalName("Công ty TNHH ABC")
            .taxCode("0101234567")
            .idCardNumberEnc(encryptionService.encrypt("012345678901"))
            .bankAccountNoEnc(encryptionService.encrypt("1234567890"))
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").scope(RoleScope.ORGANIZATION).build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationLegalProfileResponse response = organizationService.getLegalProfile(accountId);

    assertThat(response.idCardNumber()).isEqualTo("********8901");
    assertThat(response.bankAccountNo()).isEqualTo("******7890");
  }

  @Test
  void getLegalProfile_nonOrgManager_throwsForbidden() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("EVENT_STAFF").scope(RoleScope.ORGANIZATION).build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    assertThatThrownBy(() -> organizationService.getLegalProfile(accountId))
        .isInstanceOf(ForbiddenException.class)
        .hasMessage("Only ORG_MANAGER can view organization legal profile");
  }

  @Test
  void getOrganizationDocument_representative_returnsPresignedUrl() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .idCardFrontKey("org-docs/id-front.jpg")
            .idCardBackKey("org-docs/id-back.jpg")
            .businessLicenseKey("org-docs/license.pdf")
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationDocumentDownloadResponse response =
        organizationService.getOrganizationDocument(accountId, "ID_CARD_FRONT");

    assertThat(response.documentId()).isEqualTo("ID_CARD_FRONT");
    assertThat(response.objectKey()).isEqualTo("org-docs/id-front.jpg");
    assertThat(response.downloadUrl()).isEqualTo("noop://download/org-docs/id-front.jpg");
    assertThat(response.expiresInSeconds()).isEqualTo(900);

    // Also test querying by objectKey
    OrganizationDocumentDownloadResponse byKey =
        organizationService.getOrganizationDocument(accountId, "org-docs/license.pdf");
    assertThat(byKey.documentId()).isEqualTo("BUSINESS_LICENSE");
    assertThat(byKey.objectKey()).isEqualTo("org-docs/license.pdf");
  }

  @Test
  void getOrganizationDocument_nonRepresentative_throwsOrgRepresentativeRequired() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().idCardFrontKey("org-docs/id-front.jpg").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    assertThatThrownBy(
            () -> organizationService.getOrganizationDocument(accountId, "ID_CARD_FRONT"))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_REPRESENTATIVE_REQUIRED));
  }

  @Test
  void getOrganizationDocument_notFound_throwsResourceNotFound() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().build(); // no documents set
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    assertThatThrownBy(
            () -> organizationService.getOrganizationDocument(accountId, "ID_CARD_FRONT"))
        .isInstanceOf(ResourceNotFoundException.class)
        .hasMessage("Organization document not found");

    assertThatThrownBy(() -> organizationService.getOrganizationDocument(accountId, "UNKNOWN_DOC"))
        .isInstanceOf(ResourceNotFoundException.class)
        .hasMessage("Organization document not found");
  }

  @Test
  void getChangeRequests_orgManager_returnsSortedAndSanitizedRequests() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(false) // non-representative should see masked data
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    Map<String, Object> payload = new HashMap<>();
    payload.put("legalName", "New Legal Name");
    payload.put("bankAccountNoEnc", encryptionService.encrypt("1234567890"));

    OrganizationChangeRequest request1 =
        OrganizationChangeRequest.builder()
            .orgId(orgId)
            .requestedBy(accountId)
            .requestType(ChangeRequestType.LEGAL_AND_BANK_CHANGE)
            .status(ChangeRequestStatus.PENDING)
            .payload(payload)
            .build();
    request1.setId(UUID.randomUUID());
    request1.setCreatedAt(Instant.now().minusSeconds(100));
    changeRequestsById.put(request1.getId(), request1);

    List<OrganizationChangeRequestResponse> responses =
        organizationService.getChangeRequests(accountId);

    assertThat(responses).hasSize(1);
    OrganizationChangeRequestResponse resp = responses.get(0);
    assertThat(resp.id()).isEqualTo(request1.getId());
    assertThat(resp.status()).isEqualTo(ChangeRequestStatus.PENDING);
    assertThat(resp.payload().get("legalName")).isEqualTo("New Legal Name");
    assertThat(resp.payload().get("bankAccountNo")).isEqualTo("******7890");
    assertThat(resp.payload().containsKey("bankAccountNoEnc")).isFalse();
  }

  @Test
  void createChangeRequest_representative_createsPendingChangeRequest() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    CreateOrganizationChangeRequest request =
        new CreateOrganizationChangeRequest(
            "valid-stepup-token",
            "Công ty TNHH Mới",
            "0101234567",
            "456 Lê Lợi",
            "SG",
            "Nguyen Van B",
            "012345678901",
            null,
            null,
            null,
            "TCB",
            "Techcombank",
            "19031234567890",
            "CONG TY TNHH MOI",
            List.of("org-docs/doc.pdf"),
            "Đổi ngân hàng");

    OrganizationChangeRequestResponse response =
        organizationService.createChangeRequest(accountId, request);

    assertThat(response.id()).isNotNull();
    assertThat(response.status()).isEqualTo(ChangeRequestStatus.PENDING);
    assertThat(response.requestType()).isEqualTo(ChangeRequestType.LEGAL_AND_BANK_CHANGE);

    // Verify entity in repository
    OrganizationChangeRequest saved = changeRequestsById.get(response.id());
    assertThat(saved).isNotNull();
    assertThat(saved.getPayload().get("legalName")).isEqualTo("Công ty TNHH Mới");
    assertThat(saved.getPayload().containsKey("bankAccountNoEnc")).isTrue();
    assertThat(saved.getPayload().containsKey("idCardNumberEnc")).isTrue();

    // Verify ciphertext can be decrypted
    String bankEnc = (String) saved.getPayload().get("bankAccountNoEnc");
    assertThat(encryptionService.decrypt(bankEnc)).isEqualTo("19031234567890");
  }

  @Test
  void createChangeRequest_nonRepresentative_throwsOrgRepresentativeRequired() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    CreateOrganizationChangeRequest request =
        new CreateOrganizationChangeRequest(
            "token", "Name", null, null, null, null, null, null, null, null, null, null, null, null,
            null, null);

    assertThatThrownBy(() -> organizationService.createChangeRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_REPRESENTATIVE_REQUIRED));
  }

  @Test
  void createChangeRequest_taxCodeMismatch_throwsOrgTaxCodeChangeForbidden() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    CreateOrganizationChangeRequest request =
        new CreateOrganizationChangeRequest(
            "valid-token",
            "Name",
            "9999999999",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null);

    assertThatThrownBy(() -> organizationService.createChangeRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TAX_CODE_CHANGE_FORBIDDEN));
  }

  @Test
  void createChangeRequest_pendingRequestExists_throwsOrgChangeRequestPending() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membership.getId(), membership);

    // Existing pending request
    OrganizationChangeRequest existing =
        OrganizationChangeRequest.builder()
            .orgId(orgId)
            .requestedBy(accountId)
            .requestType(ChangeRequestType.LEGAL_AND_BANK_CHANGE)
            .status(ChangeRequestStatus.PENDING)
            .payload(Map.of())
            .build();
    existing.setId(UUID.randomUUID());
    changeRequestsById.put(existing.getId(), existing);

    CreateOrganizationChangeRequest request =
        new CreateOrganizationChangeRequest(
            "valid-token",
            "Name",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            null);

    assertThatThrownBy(() -> organizationService.createChangeRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_CHANGE_REQUEST_PENDING));
  }
}
