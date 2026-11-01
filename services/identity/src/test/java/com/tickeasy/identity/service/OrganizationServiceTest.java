package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.grpc.OrganizationConstraintGrpcAdapter;
import com.tickeasy.identity.model.dto.RepresentativeTransferState;
import com.tickeasy.identity.model.dto.request.AcceptRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationClosureRequest;
import com.tickeasy.identity.model.dto.request.CreateRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.dto.response.AcceptRepresentativeTransferResponse;
import com.tickeasy.identity.model.dto.response.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.response.OrganizationChangeRequestResponse;
import com.tickeasy.identity.model.dto.response.OrganizationClosureEligibilityResponse;
import com.tickeasy.identity.model.dto.response.OrganizationClosureResponse;
import com.tickeasy.identity.model.dto.response.OrganizationDocumentDownloadResponse;
import com.tickeasy.identity.model.dto.response.OrganizationLegalProfileResponse;
import com.tickeasy.identity.model.dto.response.RepresentativeTransferResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationType;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.model.mapper.OrganizationMapperImpl;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.impl.OrganizationServiceImpl;
import com.tickeasy.identity.storage.AvatarStorage;
import com.tickeasy.identity.storage.NoOpObjectStorageService;
import com.tickeasy.identity.storage.OrganizationDocumentStorage;
import io.grpc.Status;
import java.lang.reflect.Proxy;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationServiceTest {

  private static final String TEST_AES_KEY = Base64.getEncoder().encodeToString(new byte[32]);

  private final Map<UUID, OrganizationMembership> membershipsById = new HashMap<>();
  private final Map<UUID, Organization> orgsById = new HashMap<>();
  private final Map<UUID, Role> rolesById = new HashMap<>();
  private final Map<UUID, OrganizationChangeRequest> changeRequestsById = new HashMap<>();
  private final Map<UUID, Account> accountsById = new HashMap<>();

  private OrganizationMembershipRepository membershipRepository;
  private OrganizationRepository organizationRepository;
  private OrganizationChangeRequestRepository changeRequestRepository;
  private RoleRepository roleRepository;
  private PlatformStaffRoleRepository platformStaffRoleRepository;
  private AccountRepository accountRepository;
  private ObjectStorageService objectStorageService;
  private AesGcmEncryptionService encryptionService;
  private StepUpVerificationService stepUpVerificationService;
  private FakeRedisService redisService;
  private FakeOtpSender otpSender;
  private ObjectMapper objectMapper;
  private FakeOrganizationConstraintGrpcAdapter constraintGrpcAdapter;

  private OrganizationService organizationService;

  @BeforeEach
  void setUp() {
    membershipsById.clear();
    orgsById.clear();
    rolesById.clear();
    changeRequestsById.clear();
    accountsById.clear();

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
                  if ("findById".equals(name)) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(membershipsById.get(id));
                  }
                  if ("findByOrgIdAndAccountId".equals(name)) {
                    UUID orgId = (UUID) args[0];
                    UUID accountId = (UUID) args[1];
                    return membershipsById.values().stream()
                        .filter(
                            m -> orgId.equals(m.getOrgId()) && accountId.equals(m.getAccountId()))
                        .findFirst();
                  }
                  if ("save".equals(name)) {
                    OrganizationMembership m = (OrganizationMembership) args[0];
                    if (m.getId() == null) {
                      m.setId(UUID.randomUUID());
                    }
                    membershipsById.put(m.getId(), m);
                    return m;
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

    accountRepository =
        (AccountRepository)
            Proxy.newProxyInstance(
                AccountRepository.class.getClassLoader(),
                new Class<?>[] {AccountRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(accountsById.get(id));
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
    redisService = new FakeRedisService();
    otpSender = new FakeOtpSender();
    objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
    constraintGrpcAdapter = new FakeOrganizationConstraintGrpcAdapter();

    organizationService =
        new OrganizationServiceImpl(
            membershipRepository,
            organizationRepository,
            changeRequestRepository,
            roleRepository,
            platformStaffRoleRepository,
            accountRepository,
            mapper,
            objectStorageService,
            new AvatarStorage(objectStorageService, Duration.ofMinutes(15)),
            new OrganizationDocumentStorage(objectStorageService),
            encryptionService,
            stepUpVerificationService,
            redisService,
            otpSender,
            objectMapper,
            constraintGrpcAdapter);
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
            .build();
    membershipsById.put(membership.getId(), membership);

    CurrentOrganizationResponse response = organizationService.getCurrentOrganization(accountId);

    assertThat(response.getDisplayName()).isEqualTo("ABC Entertainment");
    assertThat(response.getLogoKey()).isEqualTo("org-docs/logo.png");
    assertThat(response.getLogoUrl()).isEqualTo("noop://download/org-docs/logo.png");
    assertThat(response.getContactEmail()).isEqualTo("contact@abc.vn");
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
  void updateCurrentOrganization_orgManager_updatesProfile() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .displayName("ABC")
            .status(OrganizationStatus.ACTIVE)
            .verificationStatus(VerificationStatus.APPROVED)
            .build();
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
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(membership.getId(), membership);

    UpdateOrganizationProfileRequest request = new UpdateOrganizationProfileRequest();
    request.setDisplayName("ABC Live");
    request.setLogoKey("new-logo.png");
    request.setDescription("New desc");
    request.setContactEmail("new@abc.vn");
    request.setContactPhone("0909999999");

    CurrentOrganizationResponse response =
        organizationService.updateCurrentOrganization(accountId, request);

    assertThat(response.getDisplayName()).isEqualTo("ABC Live");
    assertThat(response.getLogoKey()).isEqualTo("new-logo.png");
    assertThat(response.getDescription()).isEqualTo("New desc");
    assertThat(response.getContactEmail()).isEqualTo("new@abc.vn");
    assertThat(response.getContactPhone()).isEqualTo("0909999999");
  }

  @Test
  void updateCurrentOrganization_staffMember_throwsForbiddenException() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().status(OrganizationStatus.ACTIVE).build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("EVENT_STAFF").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(membership.getId(), membership);

    UpdateOrganizationProfileRequest request = new UpdateOrganizationProfileRequest();
    request.setDisplayName("ABC");

    assertThatThrownBy(() -> organizationService.updateCurrentOrganization(accountId, request))
        .isInstanceOf(ForbiddenException.class);
  }

  @Test
  void getLegalProfile_representative_returnsUnmaskedSensitiveData() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    String rawIdCard = "001234567890";
    String rawBankAcc = "19031234567890";

    Organization org =
        Organization.builder()
            .idCardNumberEnc(encryptionService.encrypt(rawIdCard))
            .bankAccountNoEnc(encryptionService.encrypt(rawBankAcc))
            .legalName("Công ty ABC")
            .build();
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
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationLegalProfileResponse response = organizationService.getLegalProfile(accountId);

    assertThat(response.idCardNumber()).isEqualTo(rawIdCard);
    assertThat(response.bankAccountNo()).isEqualTo(rawBankAcc);
  }

  @Test
  void getLegalProfile_nonRepresentativeManager_returnsMaskedSensitiveData() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    String rawIdCard = "001234567890";
    String rawBankAcc = "19031234567890";

    Organization org =
        Organization.builder()
            .idCardNumberEnc(encryptionService.encrypt(rawIdCard))
            .bankAccountNoEnc(encryptionService.encrypt(rawBankAcc))
            .legalName("Công ty ABC")
            .build();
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
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationLegalProfileResponse response = organizationService.getLegalProfile(accountId);

    assertThat(response.idCardNumber()).isEqualTo("********7890");
    assertThat(response.bankAccountNo()).isEqualTo("**********7890");
  }

  @Test
  void getLegalProfile_staffMember_throwsForbiddenException() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("EVENT_STAFF").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(membership.getId(), membership);

    assertThatThrownBy(() -> organizationService.getLegalProfile(accountId))
        .isInstanceOf(ForbiddenException.class);
  }

  @Test
  void getOrganizationDocument_representative_returnsPresignedUrl() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();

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
            .roleId(UUID.randomUUID())
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationDocumentDownloadResponse response =
        organizationService.getOrganizationDocument(accountId, "ID_CARD_FRONT");

    assertThat(response.documentId()).isEqualTo("ID_CARD_FRONT");
    assertThat(response.objectKey()).isEqualTo("org-docs/id-front.jpg");
    assertThat(response.downloadUrl()).contains("id-front.jpg");
  }

  @Test
  void getOrganizationDocument_nonRepresentative_throwsOrgRepresentativeRequired() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();

    Organization org = Organization.builder().idCardFrontKey("org-docs/id-front.jpg").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(UUID.randomUUID())
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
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
  void createChangeRequest_validRepresentative_createsPendingRequest() {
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
            "Công ty ABC Mới",
            "0101234567",
            "456 Lê Lợi",
            "SG",
            "Nguyen Van B",
            "001234567890",
            "key-front",
            "key-back",
            "key-license",
            "TCB",
            "Techcombank",
            "19031234567890",
            "CONG TY ABC MOI",
            List.of("org-docs/" + orgId + "/supporting-document-test.pdf"),
            "Đổi tài khoản");

    OrganizationChangeRequestResponse response =
        organizationService.createChangeRequest(accountId, request);

    assertThat(response.status()).isEqualTo(ChangeRequestStatus.PENDING);
    assertThat(response.requestType()).isEqualTo(ChangeRequestType.LEGAL_AND_BANK_CHANGE);
    assertThat(response.payload()).containsKey("legalName");
    assertThat(response.payload().get("legalName")).isEqualTo("Công ty ABC Mới");
  }

  @Test
  void createChangeRequest_taxCodeChanged_throwsOrgTaxCodeChangeForbidden() {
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

  // =========================================================================
  // Session 5c Tests: Representative Transfers
  // =========================================================================

  @Test
  void initiateRepresentativeTransfer_callerNotRepresentative_throwsOrgRepresentativeRequired() {
    UUID callerAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(roleId)
            .isRepresentative(false) // Not representative
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest(
            "valid-stepup-token", null, UUID.randomUUID(), null);

    assertThatThrownBy(
            () -> organizationService.initiateRepresentativeTransfer(callerAccountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_REPRESENTATIVE_REQUIRED));
  }

  @Test
  void initiateRepresentativeTransfer_targetNotFound_throwsOrgTransferTargetInvalid() {
    UUID callerAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest(
            "valid-stepup-token", null, UUID.randomUUID(), null);

    assertThatThrownBy(
            () -> organizationService.initiateRepresentativeTransfer(callerAccountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
  }

  @Test
  void initiateRepresentativeTransfer_targetNotOrgManager_throwsOrgTransferTargetInvalid() {
    UUID callerAccountId = UUID.randomUUID();
    UUID targetAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID managerRoleId = UUID.randomUUID();
    UUID staffRoleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role managerRole = Role.builder().id(managerRoleId).code("ORG_MANAGER").build();
    Role staffRole = Role.builder().id(staffRoleId).code("EVENT_STAFF").build();
    rolesById.put(managerRoleId, managerRole);
    rolesById.put(staffRoleId, staffRole);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(managerRoleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    OrganizationMembership targetMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(targetAccountId)
            .roleId(staffRoleId) // Only staff, not ORG_MANAGER
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(targetMembership.getId(), targetMembership);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest("valid-stepup-token", null, targetAccountId, null);

    assertThatThrownBy(
            () -> organizationService.initiateRepresentativeTransfer(callerAccountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
  }

  @Test
  void initiateRepresentativeTransfer_targetSameAsCaller_throwsOrgTransferTargetInvalid() {
    UUID callerAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest("valid-stepup-token", null, callerAccountId, null);

    assertThatThrownBy(
            () -> organizationService.initiateRepresentativeTransfer(callerAccountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
  }

  @Test
  void initiateRepresentativeTransfer_targetAccountInactive_throwsOrgTransferTargetInvalid() {
    UUID callerAccountId = UUID.randomUUID();
    UUID targetAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    OrganizationMembership targetMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(targetAccountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(targetMembership.getId(), targetMembership);

    Account targetAccount =
        Account.builder()
            .email("target@example.com")
            .status(AccountStatus.LOCKED) // Account locked
            .build();
    targetAccount.setId(targetAccountId);
    accountsById.put(targetAccountId, targetAccount);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest("valid-stepup-token", null, targetAccountId, null);

    assertThatThrownBy(
            () -> organizationService.initiateRepresentativeTransfer(callerAccountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
  }

  @Test
  void initiateRepresentativeTransfer_validRequest_success() {
    UUID callerAccountId = UUID.randomUUID();
    UUID targetAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Organization org = Organization.builder().taxCode("0101234567").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership callerMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(callerAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(callerMembership.getId(), callerMembership);

    OrganizationMembership targetMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(targetAccountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(targetMembership.getId(), targetMembership);

    Account targetAccount =
        Account.builder().email("target@example.com").status(AccountStatus.ACTIVE).build();
    targetAccount.setId(targetAccountId);
    accountsById.put(targetAccountId, targetAccount);

    CreateRepresentativeTransferRequest request =
        new CreateRepresentativeTransferRequest("valid-stepup-token", null, targetAccountId, null);

    RepresentativeTransferResponse response =
        organizationService.initiateRepresentativeTransfer(callerAccountId, request);

    assertThat(response.transferId()).isNotBlank();
    assertThat(response.targetAccountId()).isEqualTo(targetAccountId);
    assertThat(response.status()).isEqualTo("PENDING_ACCEPTANCE");
    assertThat(response.expiresInSeconds()).isEqualTo(604800L);

    // Verify OTP was sent to target email
    assertThat(otpSender.sentEmail).isEqualTo("target@example.com");
    assertThat(otpSender.sentPurpose).isEqualTo(OtpPurpose.REPRESENTATIVE_TRANSFER);
    assertThat(otpSender.sentOtp).isNotBlank();

    // Verify Redis state saved
    String key = "identity:org:rep-transfer:" + response.transferId();
    assertThat(redisService.exists(key)).isTrue();
  }

  @Test
  void acceptRepresentativeTransfer_transferNotFound_throwsOrgTransferInvalidOrExpired() {
    UUID accountId = UUID.randomUUID();
    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("123456", "v1.0", true);

    assertThatThrownBy(
            () ->
                organizationService.acceptRepresentativeTransfer(
                    accountId, "nonexistent-id", request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_INVALID_OR_EXPIRED));
  }

  @Test
  void acceptRepresentativeTransfer_callerNotTargetAccount_throwsOrgTransferInvalidOrExpired() {
    UUID callerAccountId = UUID.randomUUID();
    UUID intendedTargetId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    String transferId = UUID.randomUUID().toString();

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(orgId)
            .fromAccountId(UUID.randomUUID())
            .toAccountId(intendedTargetId)
            .otpHash(HashUtils.sha256("123456"))
            .attempts(0)
            .build();

    redisService.set("identity:org:rep-transfer:" + transferId, serialize(state));

    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("123456", "v1.0", true);

    assertThatThrownBy(
            () ->
                organizationService.acceptRepresentativeTransfer(
                    callerAccountId, transferId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_TRANSFER_INVALID_OR_EXPIRED));
  }

  @Test
  void acceptRepresentativeTransfer_wrongOtp_incrementsAttemptsAndThrowsAuthOtpInvalidOrExpired() {
    UUID targetAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    String transferId = UUID.randomUUID().toString();

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(orgId)
            .fromAccountId(UUID.randomUUID())
            .toAccountId(targetAccountId)
            .otpHash(HashUtils.sha256("123456"))
            .attempts(0)
            .build();

    String key = "identity:org:rep-transfer:" + transferId;
    redisService.set(key, serialize(state));

    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("999999", "v1.0", true);

    assertThatThrownBy(
            () ->
                organizationService.acceptRepresentativeTransfer(
                    targetAccountId, transferId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED));

    // Verify attempt incremented in Redis
    Object raw = redisService.get(key);
    assertThat(raw).isNotNull();
    RepresentativeTransferState updated = deserialize(raw);
    assertThat(updated.getAttempts()).isEqualTo(1);
  }

  @Test
  void acceptRepresentativeTransfer_maxAttempts_throwsAuthOtpMaxAttempts() {
    UUID targetAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    String transferId = UUID.randomUUID().toString();

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(orgId)
            .fromAccountId(UUID.randomUUID())
            .toAccountId(targetAccountId)
            .otpHash(HashUtils.sha256("123456"))
            .attempts(5) // Max attempts already reached
            .build();

    String key = "identity:org:rep-transfer:" + transferId;
    redisService.set(key, serialize(state));

    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("123456", "v1.0", true);

    assertThatThrownBy(
            () ->
                organizationService.acceptRepresentativeTransfer(
                    targetAccountId, transferId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.AUTH_OTP_MAX_ATTEMPTS));
  }

  @Test
  void acceptRepresentativeTransfer_validRequestWithoutLegalChange_success() {
    UUID oldRepAccountId = UUID.randomUUID();
    UUID newRepAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();
    String transferId = UUID.randomUUID().toString();

    Organization org =
        Organization.builder()
            .ownerAccountId(oldRepAccountId)
            .contractVersion("v1.0")
            .status(OrganizationStatus.ACTIVE)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership oldMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(oldRepAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(oldMembership.getId(), oldMembership);

    OrganizationMembership newMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(newRepAccountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(newMembership.getId(), newMembership);

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(orgId)
            .fromAccountId(oldRepAccountId)
            .toAccountId(newRepAccountId)
            .otpHash(HashUtils.sha256("123456"))
            .attempts(0)
            .legalChangePayload(null)
            .build();

    String key = "identity:org:rep-transfer:" + transferId;
    redisService.set(key, serialize(state));

    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("123456", "v2.0", true);

    AcceptRepresentativeTransferResponse response =
        organizationService.acceptRepresentativeTransfer(newRepAccountId, transferId, request);

    assertThat(response.transferId()).isEqualTo(transferId);
    assertThat(response.status()).isEqualTo("COMPLETED");
    assertThat(response.newRepresentativeAccountId()).isEqualTo(newRepAccountId);

    // Old rep demoted, new rep promoted
    assertThat(oldMembership.isRepresentative()).isFalse();
    assertThat(newMembership.isRepresentative()).isTrue();

    // Org owner and contract updated
    assertThat(org.getOwnerAccountId()).isEqualTo(newRepAccountId);
    assertThat(org.getContractVersion()).isEqualTo("v2.0");
    assertThat(org.getContractAcceptedAt()).isNotNull();

    // Redis key cleaned up
    assertThat(redisService.exists(key)).isFalse();
  }

  @Test
  void acceptRepresentativeTransfer_validRequestWithLegalChange_successAndCreatesChangeRequest() {
    UUID oldRepAccountId = UUID.randomUUID();
    UUID newRepAccountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();
    String transferId = UUID.randomUUID().toString();

    Organization org =
        Organization.builder()
            .ownerAccountId(oldRepAccountId)
            .contractVersion("v1.0")
            .status(OrganizationStatus.ACTIVE)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    OrganizationMembership oldMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(oldRepAccountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(oldMembership.getId(), oldMembership);

    OrganizationMembership newMembership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(newRepAccountId)
            .roleId(roleId)
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .build();
    membershipsById.put(newMembership.getId(), newMembership);

    Map<String, Object> legalPayload = Map.of("legalName", "Công ty Mới");

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(orgId)
            .fromAccountId(oldRepAccountId)
            .toAccountId(newRepAccountId)
            .otpHash(HashUtils.sha256("123456"))
            .attempts(0)
            .legalChangePayload(legalPayload)
            .build();

    String key = "identity:org:rep-transfer:" + transferId;
    redisService.set(key, serialize(state));

    AcceptRepresentativeTransferRequest request =
        new AcceptRepresentativeTransferRequest("123456", "v2.0", true);

    AcceptRepresentativeTransferResponse response =
        organizationService.acceptRepresentativeTransfer(newRepAccountId, transferId, request);

    assertThat(response.status()).isEqualTo("COMPLETED");

    // OrganizationChangeRequest created with status PENDING
    assertThat(changeRequestsById).hasSize(1);
    OrganizationChangeRequest created = changeRequestsById.values().iterator().next();
    assertThat(created.getOrgId()).isEqualTo(orgId);
    assertThat(created.getRequestedBy()).isEqualTo(newRepAccountId);
    assertThat(created.getStatus()).isEqualTo(ChangeRequestStatus.PENDING);
    assertThat(created.getPayload()).containsEntry("legalName", "Công ty Mới");
  }

  @Test
  void checkClosureEligibility_notMember_throwsOrgNotMember() {
    UUID accountId = UUID.randomUUID();

    assertThatThrownBy(() -> organizationService.checkClosureEligibility(accountId))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_NOT_MEMBER));
  }

  @Test
  void checkClosureEligibility_notOrgManagerNorRepresentative_throwsForbidden() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("EVENT_STAFF").build();
    rolesById.put(roleId, role);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(false)
            .build();
    membershipsById.put(membership.getId(), membership);

    assertThatThrownBy(() -> organizationService.checkClosureEligibility(accountId))
        .isInstanceOf(ForbiddenException.class);
  }

  @Test
  void checkClosureEligibility_grpcUnavailable_throwsOrgConstraintCheckUnavailable() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(false)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unavailable = true;

    assertThatThrownBy(() -> organizationService.checkClosureEligibility(accountId))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_CONSTRAINT_CHECK_UNAVAILABLE));
  }

  @Test
  void checkClosureEligibility_hasUnfinishedEvents_returnsNotEligibleWithReason() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unfinishedEvents = true;

    OrganizationClosureEligibilityResponse response =
        organizationService.checkClosureEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons()).hasSize(1);
    assertThat(response.getReasons().get(0).getCode()).isEqualTo("HAS_UNFINISHED_EVENTS");
  }

  @Test
  void checkClosureEligibility_hasUnsettledPayouts_returnsNotEligibleWithReason() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unsettledPayouts = true;

    OrganizationClosureEligibilityResponse response =
        organizationService.checkClosureEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons()).hasSize(1);
    assertThat(response.getReasons().get(0).getCode()).isEqualTo("HAS_UNSETTLED_PAYOUTS");
  }

  @Test
  void checkClosureEligibility_hasUnpaidDebts_returnsNotEligibleWithReason() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unpaidDebts = true;

    OrganizationClosureEligibilityResponse response =
        organizationService.checkClosureEligibility(accountId);

    assertThat(response.isEligible()).isFalse();
    assertThat(response.getReasons()).hasSize(1);
    assertThat(response.getReasons().get(0).getCode()).isEqualTo("HAS_UNPAID_DEBTS");
  }

  @Test
  void checkClosureEligibility_allConditionsMet_returnsEligibleTrue() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(false)
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationClosureEligibilityResponse response =
        organizationService.checkClosureEligibility(accountId);

    assertThat(response.isEligible()).isTrue();
    assertThat(response.getReasons()).isEmpty();
  }

  @Test
  void createClosureRequest_notMember_throwsOrgNotMember() {
    UUID accountId = UUID.randomUUID();
    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Closing organization");

    assertThatThrownBy(() -> organizationService.createClosureRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_NOT_MEMBER));
  }

  @Test
  void createClosureRequest_notRepresentative_throwsOrgRepresentativeRequired() {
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
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(false)
            .build();
    membershipsById.put(membership.getId(), membership);

    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Closing organization");

    assertThatThrownBy(() -> organizationService.createClosureRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_REPRESENTATIVE_REQUIRED));
  }

  @Test
  void createClosureRequest_grpcUnavailable_throwsOrgConstraintCheckUnavailable() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    Organization org = Organization.builder().displayName("Org A").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unavailable = true;

    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Closing organization");

    assertThatThrownBy(() -> organizationService.createClosureRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_CONSTRAINT_CHECK_UNAVAILABLE));
  }

  @Test
  void createClosureRequest_notEligible_throwsOrgClosureNotEligible() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    Organization org = Organization.builder().displayName("Org A").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    constraintGrpcAdapter.unfinishedEvents = true;

    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Closing organization");

    assertThatThrownBy(() -> organizationService.createClosureRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_CLOSURE_NOT_ELIGIBLE));
  }

  @Test
  void createClosureRequest_alreadyHasPendingRequest_throwsOrgChangeRequestPending() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    Organization org = Organization.builder().displayName("Org A").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationChangeRequest existing =
        OrganizationChangeRequest.builder()
            .orgId(orgId)
            .requestedBy(accountId)
            .requestType(ChangeRequestType.CLOSURE_REQUEST)
            .status(ChangeRequestStatus.PENDING)
            .payload(Map.of("reason", "Earlier request"))
            .build();
    existing.setId(UUID.randomUUID());
    changeRequestsById.put(existing.getId(), existing);

    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Closing organization");

    assertThatThrownBy(() -> organizationService.createClosureRequest(accountId, request))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_CHANGE_REQUEST_PENDING));
  }

  @Test
  void createClosureRequest_success_createsPendingClosureRequestAndReturnsResponse() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    Organization org = Organization.builder().displayName("Org A").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    CreateOrganizationClosureRequest request =
        new CreateOrganizationClosureRequest("Business operations completed");

    OrganizationClosureResponse response =
        organizationService.createClosureRequest(accountId, request);

    assertThat(response.requestId()).isNotNull();
    assertThat(response.organizationId()).isEqualTo(orgId);
    assertThat(response.requestType()).isEqualTo(ChangeRequestType.CLOSURE_REQUEST);
    assertThat(response.status()).isEqualTo(ChangeRequestStatus.PENDING);

    OrganizationChangeRequest saved = changeRequestsById.get(response.requestId());
    assertThat(saved).isNotNull();
    assertThat(saved.getOrgId()).isEqualTo(orgId);
    assertThat(saved.getRequestedBy()).isEqualTo(accountId);
    assertThat(saved.getRequestType()).isEqualTo(ChangeRequestType.CLOSURE_REQUEST);
    assertThat(saved.getStatus()).isEqualTo(ChangeRequestStatus.PENDING);
    assertThat(saved.getPayload()).containsEntry("reason", "Business operations completed");
  }

  @Test
  void createClosureRequest_nullReason_savesEmptyReasonAndSucceeds() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Role role = Role.builder().id(roleId).code("ORG_MANAGER").build();
    rolesById.put(roleId, role);

    Organization org = Organization.builder().displayName("Org A").build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .isRepresentative(true)
            .build();
    membershipsById.put(membership.getId(), membership);

    OrganizationClosureResponse response =
        organizationService.createClosureRequest(accountId, null);

    assertThat(response.requestId()).isNotNull();
    OrganizationChangeRequest saved = changeRequestsById.get(response.requestId());
    assertThat(saved).isNotNull();
    assertThat(saved.getPayload()).containsEntry("reason", "");
  }

  private String serialize(Object obj) {
    try {
      return objectMapper.writeValueAsString(obj);
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  private RepresentativeTransferState deserialize(Object raw) {
    try {
      return objectMapper.readValue(raw.toString(), RepresentativeTransferState.class);
    } catch (Exception e) {
      throw new RuntimeException(e);
    }
  }

  private static class FakeRedisService extends RedisService {
    private final Map<String, Object> storage = new HashMap<>();
    private final Map<String, Long> expires = new HashMap<>();
    private final Map<String, Set<Object>> sets = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public void set(String key, Object value) {
      storage.put(key, value);
    }

    @Override
    public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
      storage.put(key, value);
      expires.put(key, unit.toSeconds(timeout));
    }

    @Override
    public Object get(String key) {
      return storage.get(key);
    }

    @Override
    public void delete(String key) {
      storage.remove(key);
      expires.remove(key);
      sets.remove(key);
    }

    @Override
    public boolean exists(String key) {
      return storage.containsKey(key);
    }

    @Override
    public Long getExpire(String key) {
      return expires.getOrDefault(key, -1L);
    }

    @Override
    public Long sAdd(String key, Object... values) {
      Set<Object> members = sets.computeIfAbsent(key, ignored -> new HashSet<>());
      long originalSize = members.size();
      Collections.addAll(members, values);
      return (long) members.size() - originalSize;
    }

    @Override
    public Long sRem(String key, Object... values) {
      Set<Object> members = sets.get(key);
      if (members == null) {
        return 0L;
      }
      long removed = 0;
      for (Object value : values) {
        if (members.remove(value)) {
          removed++;
        }
      }
      return removed;
    }

    @Override
    public Set<Object> sMembers(String key) {
      return sets.getOrDefault(key, Collections.emptySet());
    }

    @Override
    public Boolean expire(String key, long timeout, TimeUnit unit) {
      if (!storage.containsKey(key) && !sets.containsKey(key)) {
        return false;
      }
      expires.put(key, unit.toSeconds(timeout));
      return true;
    }
  }

  private static class FakeOtpSender implements OtpSender {
    String sentEmail;
    OtpPurpose sentPurpose;
    String sentOtp;
    int sentExpiresInSeconds;

    @Override
    public void sendOtp(String email, OtpPurpose purpose, String otp, int expiresInSeconds) {
      this.sentEmail = email;
      this.sentPurpose = purpose;
      this.sentOtp = otp;
      this.sentExpiresInSeconds = expiresInSeconds;
    }
  }

  private static class FakeOrganizationConstraintGrpcAdapter
      extends OrganizationConstraintGrpcAdapter {
    boolean unfinishedEvents = false;
    boolean unsettledPayouts = false;
    boolean unpaidDebts = false;
    boolean unavailable = false;

    @Override
    public boolean hasUnfinishedEvents(UUID orgId) {
      if (unavailable) {
        throw Status.UNAVAILABLE.withDescription("Service unavailable").asRuntimeException();
      }
      return unfinishedEvents;
    }

    @Override
    public boolean hasUnsettledPayouts(UUID orgId) {
      if (unavailable) {
        throw Status.UNAVAILABLE.withDescription("Service unavailable").asRuntimeException();
      }
      return unsettledPayouts;
    }

    @Override
    public boolean hasUnpaidDebts(UUID orgId) {
      if (unavailable) {
        throw Status.UNAVAILABLE.withDescription("Service unavailable").asRuntimeException();
      }
      return unpaidDebts;
    }
  }
}
