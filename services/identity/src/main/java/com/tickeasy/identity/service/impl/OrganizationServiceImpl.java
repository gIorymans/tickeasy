package com.tickeasy.identity.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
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
import com.tickeasy.identity.model.dto.response.OrganizationClosureEligibilityReason;
import com.tickeasy.identity.model.dto.response.OrganizationClosureEligibilityResponse;
import com.tickeasy.identity.model.dto.response.OrganizationClosureResponse;
import com.tickeasy.identity.model.dto.response.OrganizationDocumentDownloadResponse;
import com.tickeasy.identity.model.dto.response.OrganizationDocumentUploadResponse;
import com.tickeasy.identity.model.dto.response.OrganizationLegalProfileResponse;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.PendingRepresentativeTransferResponse;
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
import com.tickeasy.identity.model.enums.OrganizationUploadDocumentType;
import com.tickeasy.identity.model.enums.OtpPurpose;
import com.tickeasy.identity.model.enums.StepUpAction;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.OrganizationService;
import com.tickeasy.identity.service.OtpSender;
import com.tickeasy.identity.service.StepUpVerificationService;
import com.tickeasy.identity.storage.AvatarStorage;
import com.tickeasy.identity.storage.OrganizationDocumentStorage;
import io.grpc.StatusRuntimeException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationServiceImpl implements OrganizationService {

  private static final String TRANSFER_PREFIX = "identity:org:rep-transfer:";
  private static final String TRANSFER_ACCOUNT_INDEX_PREFIX = "identity:org:rep-transfer-account:";
  private static final long TRANSFER_EXPIRY_SECONDS = 7 * 24 * 3600L;
  private static final int MAX_OTP_ATTEMPTS = 5;

  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final OrganizationRepository organizationRepository;
  private final OrganizationChangeRequestRepository organizationChangeRequestRepository;
  private final RoleRepository roleRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final AccountRepository accountRepository;
  private final OrganizationMapper organizationMapper;
  private final ObjectStorageService objectStorageService;
  private final AvatarStorage avatarStorage;
  private final OrganizationDocumentStorage organizationDocumentStorage;
  private final AesGcmEncryptionService encryptionService;
  private final StepUpVerificationService stepUpVerificationService;
  private final RedisService redisService;
  private final OtpSender otpSender;
  private final ObjectMapper objectMapper;
  private final OrganizationConstraintGrpcAdapter organizationConstraintGrpcAdapter;

  private final SecureRandom secureRandom = new SecureRandom();

  @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}")
  private Duration presignedUrlExpiry = Duration.ofMinutes(15);

  @Value("${tickeasy.auth.otp.fixed-code:}")
  private String fixedOtpCode;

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
    assertOrgManager(membership, "Only ORG_MANAGER can update organization profile");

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

  @Override
  @Transactional(readOnly = true)
  public OrganizationLegalProfileResponse getLegalProfile(UUID accountId) {
    OrganizationMembership membership = getActiveMembership(accountId);
    assertOrgManager(membership, "Only ORG_MANAGER can view organization legal profile");

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    String idCardNumber;
    String bankAccountNo;

    if (membership.isRepresentative()) {
      idCardNumber = decryptOrNull(organization.getIdCardNumberEnc());
      bankAccountNo = decryptOrNull(organization.getBankAccountNoEnc());
    } else {
      idCardNumber = decryptAndMaskOrNull(organization.getIdCardNumberEnc());
      bankAccountNo = decryptAndMaskOrNull(organization.getBankAccountNoEnc());
    }

    return new OrganizationLegalProfileResponse(
        organization.getId(),
        organization.getOrgType(),
        organization.getLegalName(),
        organization.getTaxCode(),
        organization.getAddress(),
        organization.getCityCode(),
        organization.getLegalRepresentativeName(),
        idCardNumber,
        organization.getIdCardFrontKey(),
        organization.getIdCardBackKey(),
        organization.getBusinessLicenseKey(),
        organization.getBankCode(),
        organization.getBankName(),
        bankAccountNo,
        organization.getBankAccountHolder());
  }

  @Override
  @Transactional(readOnly = true)
  public OrganizationDocumentDownloadResponse getOrganizationDocument(
      UUID accountId, String documentId) {
    if (!StringUtils.hasText(documentId)) {
      throw new ResourceNotFoundException("Organization document not found");
    }

    OrganizationMembership membership = getActiveMembership(accountId);
    assertRepresentativeOrPlatformAdmin(membership, accountId);

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    String targetDocId;
    String targetKey;

    String trimmedDocId = documentId.trim();
    if ("ID_CARD_FRONT".equalsIgnoreCase(trimmedDocId)
        || trimmedDocId.equals(organization.getIdCardFrontKey())) {
      targetDocId = "ID_CARD_FRONT";
      targetKey = organization.getIdCardFrontKey();
    } else if ("ID_CARD_BACK".equalsIgnoreCase(trimmedDocId)
        || trimmedDocId.equals(organization.getIdCardBackKey())) {
      targetDocId = "ID_CARD_BACK";
      targetKey = organization.getIdCardBackKey();
    } else if ("BUSINESS_LICENSE".equalsIgnoreCase(trimmedDocId)
        || trimmedDocId.equals(organization.getBusinessLicenseKey())) {
      targetDocId = "BUSINESS_LICENSE";
      targetKey = organization.getBusinessLicenseKey();
    } else {
      throw new ResourceNotFoundException("Organization document not found");
    }

    if (targetKey == null || targetKey.isBlank()) {
      throw new ResourceNotFoundException("Organization document not found");
    }

    String downloadUrl =
        objectStorageService.createPresignedDownloadUrl(targetKey, presignedUrlExpiry);
    return new OrganizationDocumentDownloadResponse(
        targetDocId, targetKey, downloadUrl, presignedUrlExpiry.toSeconds());
  }

  @Override
  @Transactional(readOnly = true)
  public OrganizationDocumentUploadResponse uploadOrganizationDocument(
      UUID accountId, OrganizationUploadDocumentType documentType, MultipartFile file) {
    OrganizationMembership membership = getActiveMembership(accountId);
    assertOrgManager(membership, "Only ORG_MANAGER can upload organization documents");
    if (documentType == OrganizationUploadDocumentType.SUPPORTING_DOCUMENT
        && !membership.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }

    String documentKey =
        organizationDocumentStorage.upload(membership.getOrgId(), documentType, file);
    return new OrganizationDocumentUploadResponse(documentKey, documentType);
  }

  @Override
  @Transactional(readOnly = true)
  public List<OrganizationMemberResponse> getOrganizationMembers(UUID accountId) {
    OrganizationMembership callerMembership = getActiveMembership(accountId);
    assertOrgManager(callerMembership, "Only ORG_MANAGER can view organization members");

    List<OrganizationMembership> memberships =
        organizationMembershipRepository.findByOrgId(callerMembership.getOrgId());
    Set<UUID> accountIds = new HashSet<>();
    Set<UUID> roleIds = new HashSet<>();
    memberships.forEach(
        membership -> {
          accountIds.add(membership.getAccountId());
          roleIds.add(membership.getRoleId());
        });

    Map<UUID, Account> accountsById = new HashMap<>();
    accountRepository
        .findAllById(accountIds)
        .forEach(account -> accountsById.put(account.getId(), account));
    Map<UUID, Role> rolesById = new HashMap<>();
    roleRepository.findAllById(roleIds).forEach(role -> rolesById.put(role.getId(), role));

    return memberships.stream()
        .sorted(Comparator.comparing(OrganizationMembership::getJoinedAt))
        .map(
            membership -> {
              Account account = accountsById.get(membership.getAccountId());
              Role role = rolesById.get(membership.getRoleId());
              if (account == null || role == null) {
                throw new ResourceNotFoundException("Organization member data not found");
              }
              return organizationMapper.toOrganizationMemberResponse(
                  membership,
                  account,
                  role,
                  avatarStorage.createDownloadUrl(account.getAvatarKey()));
            })
        .toList();
  }

  @Override
  @Transactional(readOnly = true)
  public List<OrganizationChangeRequestResponse> getChangeRequests(UUID accountId) {
    OrganizationMembership membership = getActiveMembership(accountId);
    assertOrgManager(membership, "Only ORG_MANAGER can view organization change requests");

    List<OrganizationChangeRequest> requests =
        organizationChangeRequestRepository.findByOrgIdAndRequestTypeOrderByCreatedAtDesc(
            membership.getOrgId(), ChangeRequestType.LEGAL_AND_BANK_CHANGE);

    return requests.stream()
        .map(req -> toChangeRequestResponse(req, membership.isRepresentative()))
        .toList();
  }

  @Override
  @Transactional
  public OrganizationChangeRequestResponse createChangeRequest(
      UUID accountId, CreateOrganizationChangeRequest request) {
    OrganizationMembership membership = getActiveMembership(accountId);
    if (!membership.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }
    organizationDocumentStorage.validateSupportingDocumentKeys(
        membership.getOrgId(), request.supportingDocumentKeys());

    stepUpVerificationService.consumeToken(
        accountId, StepUpAction.LEGAL_CHANGE, request.verificationToken());

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    if (StringUtils.hasText(request.taxCode())
        && !request.taxCode().trim().equals(organization.getTaxCode())) {
      throw new BusinessException(ErrorCode.ORG_TAX_CODE_CHANGE_FORBIDDEN);
    }

    boolean hasPending =
        organizationChangeRequestRepository.existsByOrgIdAndRequestTypeAndStatusIn(
            organization.getId(),
            ChangeRequestType.LEGAL_AND_BANK_CHANGE,
            List.of(ChangeRequestStatus.PENDING, ChangeRequestStatus.REVIEWING));
    if (hasPending) {
      throw new BusinessException(ErrorCode.ORG_CHANGE_REQUEST_PENDING);
    }

    Map<String, Object> payload = new LinkedHashMap<>();
    if (StringUtils.hasText(request.legalName())) {
      payload.put("legalName", request.legalName().trim());
    }
    if (StringUtils.hasText(request.taxCode())) {
      payload.put("taxCode", request.taxCode().trim());
    }
    if (StringUtils.hasText(request.address())) {
      payload.put("address", request.address().trim());
    }
    if (StringUtils.hasText(request.cityCode())) {
      payload.put("cityCode", request.cityCode().trim());
    }
    if (StringUtils.hasText(request.legalRepresentativeName())) {
      payload.put("legalRepresentativeName", request.legalRepresentativeName().trim());
    }
    if (StringUtils.hasText(request.idCardNumber())) {
      payload.put("idCardNumberEnc", encryptionService.encrypt(request.idCardNumber().trim()));
    }
    if (StringUtils.hasText(request.idCardFrontKey())) {
      payload.put("idCardFrontKey", request.idCardFrontKey().trim());
    }
    if (StringUtils.hasText(request.idCardBackKey())) {
      payload.put("idCardBackKey", request.idCardBackKey().trim());
    }
    if (StringUtils.hasText(request.businessLicenseKey())) {
      payload.put("businessLicenseKey", request.businessLicenseKey().trim());
    }
    if (StringUtils.hasText(request.bankCode())) {
      payload.put("bankCode", request.bankCode().trim());
    }
    if (StringUtils.hasText(request.bankName())) {
      payload.put("bankName", request.bankName().trim());
    }
    if (StringUtils.hasText(request.bankAccountNo())) {
      payload.put("bankAccountNoEnc", encryptionService.encrypt(request.bankAccountNo().trim()));
    }
    if (StringUtils.hasText(request.bankAccountHolder())) {
      payload.put("bankAccountHolder", request.bankAccountHolder().trim());
    }
    if (request.supportingDocumentKeys() != null) {
      payload.put("supportingDocumentKeys", request.supportingDocumentKeys());
    }
    if (StringUtils.hasText(request.reason())) {
      payload.put("reason", request.reason().trim());
    }

    OrganizationChangeRequest changeRequest =
        OrganizationChangeRequest.builder()
            .orgId(organization.getId())
            .requestedBy(accountId)
            .requestType(ChangeRequestType.LEGAL_AND_BANK_CHANGE)
            .status(ChangeRequestStatus.PENDING)
            .payload(payload)
            .build();

    OrganizationChangeRequest saved = organizationChangeRequestRepository.save(changeRequest);
    log.info(
        "Created legal change request {} for organization {} by representative account {}",
        saved.getId(),
        organization.getId(),
        accountId);

    return toChangeRequestResponse(saved, true);
  }

  @Override
  @Transactional
  public RepresentativeTransferResponse initiateRepresentativeTransfer(
      UUID accountId, CreateRepresentativeTransferRequest request) {
    OrganizationMembership membership = getActiveMembership(accountId);
    if (!membership.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }
    if (request.legalChangePayload() != null) {
      validateSupportingDocumentPayload(membership.getOrgId(), request.legalChangePayload());
    }

    stepUpVerificationService.consumeToken(
        accountId, StepUpAction.REPRESENTATIVE_TRANSFER, request.verificationToken());

    UUID targetAccountId;
    OrganizationMembership targetMembership;

    if (request.targetMemberId() != null) {
      targetMembership =
          organizationMembershipRepository.findById(request.targetMemberId()).orElse(null);
      if (targetMembership == null || !membership.getOrgId().equals(targetMembership.getOrgId())) {
        throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
      }
      targetAccountId = targetMembership.getAccountId();
    } else if (request.targetAccountId() != null) {
      targetAccountId = request.targetAccountId();
      targetMembership =
          organizationMembershipRepository
              .findByOrgIdAndAccountId(membership.getOrgId(), targetAccountId)
              .orElse(null);
      if (targetMembership == null) {
        throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
      }
    } else {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    if (targetMembership.getStatus() != MembershipStatus.ACTIVE
        || targetAccountId.equals(accountId)) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    Role targetRole =
        roleRepository
            .findById(targetMembership.getRoleId())
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
    if (!"ORG_MANAGER".equals(targetRole.getCode())) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    Account targetAccount =
        accountRepository
            .findById(targetAccountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
    if (targetAccount.getStatus() != AccountStatus.ACTIVE
        || !StringUtils.hasText(targetAccount.getEmail())) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    Map<String, Object> sanitizedLegalPayload = null;
    if (request.legalChangePayload() != null && !request.legalChangePayload().isEmpty()) {
      sanitizedLegalPayload = new LinkedHashMap<>(request.legalChangePayload());
      if (sanitizedLegalPayload.containsKey("taxCode")) {
        Object taxCodeObj = sanitizedLegalPayload.get("taxCode");
        if (taxCodeObj != null && !taxCodeObj.toString().trim().equals(organization.getTaxCode())) {
          throw new BusinessException(ErrorCode.ORG_TAX_CODE_CHANGE_FORBIDDEN);
        }
      }

      boolean hasPending =
          organizationChangeRequestRepository.existsByOrgIdAndRequestTypeAndStatusIn(
              organization.getId(),
              ChangeRequestType.LEGAL_AND_BANK_CHANGE,
              List.of(ChangeRequestStatus.PENDING, ChangeRequestStatus.REVIEWING));
      if (hasPending) {
        throw new BusinessException(ErrorCode.ORG_CHANGE_REQUEST_PENDING);
      }

      if (sanitizedLegalPayload.containsKey("bankAccountNo")) {
        Object acc = sanitizedLegalPayload.remove("bankAccountNo");
        if (acc != null && StringUtils.hasText(acc.toString())) {
          sanitizedLegalPayload.put(
              "bankAccountNoEnc", encryptionService.encrypt(acc.toString().trim()));
        }
      }
      if (sanitizedLegalPayload.containsKey("idCardNumber")) {
        Object idCard = sanitizedLegalPayload.remove("idCardNumber");
        if (idCard != null && StringUtils.hasText(idCard.toString())) {
          sanitizedLegalPayload.put(
              "idCardNumberEnc", encryptionService.encrypt(idCard.toString().trim()));
        }
      }
    }

    String transferId = UUID.randomUUID().toString();
    String otp = generateOtpCode();
    String otpHash = HashUtils.sha256(otp);

    RepresentativeTransferState state =
        RepresentativeTransferState.builder()
            .transferId(transferId)
            .orgId(organization.getId())
            .fromAccountId(accountId)
            .toAccountId(targetAccountId)
            .otpHash(otpHash)
            .attempts(0)
            .legalChangePayload(sanitizedLegalPayload)
            .createdAt(Instant.now())
            .build();

    saveTransferState(state);
    registerInitiationRollbackCleanup(state);

    try {
      otpSender.sendOtp(
          targetAccount.getEmail(),
          OtpPurpose.REPRESENTATIVE_TRANSFER,
          otp,
          (int) TRANSFER_EXPIRY_SECONDS);
    } catch (RuntimeException exception) {
      deleteTransferStateQuietly(state);
      throw exception;
    }

    log.info(
        "Initiated representative transfer {} for org {} from account {} to account {}",
        transferId,
        organization.getId(),
        accountId,
        targetAccountId);

    return new RepresentativeTransferResponse(
        transferId, targetAccountId, "PENDING_ACCEPTANCE", TRANSFER_EXPIRY_SECONDS);
  }

  @Override
  @Transactional
  public AcceptRepresentativeTransferResponse acceptRepresentativeTransfer(
      UUID accountId, String transferId, AcceptRepresentativeTransferRequest request) {
    if (!StringUtils.hasText(transferId)
        || !StringUtils.hasText(request.otp())
        || !request.contractAccepted()
        || !StringUtils.hasText(request.contractVersion())) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }

    String transferKey = TRANSFER_PREFIX + transferId.trim();
    Object rawState = redisService.get(transferKey);
    if (rawState == null) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_INVALID_OR_EXPIRED);
    }

    RepresentativeTransferState state = deserialize(rawState, RepresentativeTransferState.class);
    if (!accountId.equals(state.getToAccountId())) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_INVALID_OR_EXPIRED);
    }

    if (state.getAttempts() >= MAX_OTP_ATTEMPTS) {
      throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
    }

    if (!HashUtils.sha256(request.otp().trim()).equalsIgnoreCase(state.getOtpHash())) {
      int attempts = state.getAttempts() + 1;
      if (attempts >= MAX_OTP_ATTEMPTS) {
        throw new BusinessException(ErrorCode.AUTH_OTP_MAX_ATTEMPTS);
      }
      state.setAttempts(attempts);
      Long remainingTtl = redisService.getExpire(transferKey);
      long ttl = remainingTtl != null && remainingTtl > 0 ? remainingTtl : TRANSFER_EXPIRY_SECONDS;
      saveValue(transferKey, state, ttl);
      throw new BusinessException(ErrorCode.AUTH_OTP_INVALID_OR_EXPIRED);
    }

    OrganizationMembership toMembership =
        organizationMembershipRepository
            .findByOrgIdAndAccountId(state.getOrgId(), accountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID));

    if (toMembership.getStatus() != MembershipStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    Role targetRole =
        roleRepository
            .findById(toMembership.getRoleId())
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID));
    if (!"ORG_MANAGER".equals(targetRole.getCode())) {
      throw new BusinessException(ErrorCode.ORG_TRANSFER_TARGET_INVALID);
    }

    OrganizationMembership fromMembership =
        organizationMembershipRepository
            .findByOrgIdAndAccountId(state.getOrgId(), state.getFromAccountId())
            .orElse(null);
    if (fromMembership != null) {
      fromMembership.setRepresentative(false);
      organizationMembershipRepository.save(fromMembership);
    }

    toMembership.setRepresentative(true);
    organizationMembershipRepository.save(toMembership);

    Organization organization =
        organizationRepository
            .findById(state.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
    organization.setOwnerAccountId(accountId);
    organization.setContractVersion(request.contractVersion().trim());
    organization.setContractAcceptedAt(Instant.now());
    organizationRepository.save(organization);

    if (state.getLegalChangePayload() != null && !state.getLegalChangePayload().isEmpty()) {
      OrganizationChangeRequest changeRequest =
          OrganizationChangeRequest.builder()
              .orgId(organization.getId())
              .requestedBy(accountId)
              .requestType(ChangeRequestType.LEGAL_AND_BANK_CHANGE)
              .status(ChangeRequestStatus.PENDING)
              .payload(state.getLegalChangePayload())
              .build();
      organizationChangeRequestRepository.save(changeRequest);
    }

    registerAcceptedTransferCleanup(state);

    log.info(
        "Completed representative transfer {} for org {}: new representative is account {}",
        transferId,
        organization.getId(),
        accountId);

    return new AcceptRepresentativeTransferResponse(transferId, "COMPLETED", accountId);
  }

  @Override
  @Transactional(readOnly = true)
  public PendingRepresentativeTransferResponse getPendingRepresentativeTransfer(UUID accountId) {
    OrganizationMembership callerMembership = getActiveMembership(accountId);
    assertOrgManager(callerMembership, "Only ORG_MANAGER can view representative transfers");

    String accountIndexKey = transferAccountIndexKey(accountId);
    Set<Object> indexedTransferIds = redisService.sMembers(accountIndexKey);
    if (indexedTransferIds == null || indexedTransferIds.isEmpty()) {
      return null;
    }

    List<PendingTransfer> pendingTransfers =
        indexedTransferIds.stream()
            .map(Object::toString)
            .map(transferId -> readIndexedTransfer(accountId, callerMembership, transferId))
            .filter(Objects::nonNull)
            .sorted(
                Comparator.comparing(
                        (PendingTransfer candidate) -> candidate.state().getCreatedAt())
                    .reversed())
            .toList();
    return pendingTransfers.stream()
        .map(this::toPendingTransferResponse)
        .filter(Objects::nonNull)
        .findFirst()
        .orElse(null);
  }

  private PendingRepresentativeTransferResponse toPendingTransferResponse(
      PendingTransfer pendingTransfer) {
    RepresentativeTransferState state = pendingTransfer.state();
    Organization organization =
        organizationRepository
            .findById(state.getOrgId())
            .orElseGet(
                () -> {
                  deleteTransferStateQuietly(state);
                  return null;
                });
    if (organization == null) {
      return null;
    }

    List<OrganizationMembership> transferMemberships =
        organizationMembershipRepository.findByOrgId(state.getOrgId()).stream()
            .filter(
                membership ->
                    membership.getAccountId().equals(state.getFromAccountId())
                        || membership.getAccountId().equals(state.getToAccountId()))
            .toList();
    Map<UUID, OrganizationMembership> membershipsByAccountId = new HashMap<>();
    transferMemberships.forEach(
        membership -> membershipsByAccountId.put(membership.getAccountId(), membership));

    Map<UUID, Account> accountsById = new HashMap<>();
    accountRepository
        .findAllById(List.of(state.getFromAccountId(), state.getToAccountId()))
        .forEach(account -> accountsById.put(account.getId(), account));

    OrganizationMembership fromMembership = membershipsByAccountId.get(state.getFromAccountId());
    OrganizationMembership toMembership = membershipsByAccountId.get(state.getToAccountId());
    Account fromAccount = accountsById.get(state.getFromAccountId());
    Account toAccount = accountsById.get(state.getToAccountId());
    if (fromMembership == null
        || toMembership == null
        || fromAccount == null
        || toAccount == null) {
      deleteTransferStateQuietly(state);
      return null;
    }

    return new PendingRepresentativeTransferResponse(
        state.getTransferId(),
        organization.getId(),
        organization.getDisplayName(),
        state.getFromAccountId(),
        fromMembership.getId(),
        accountDisplayName(fromAccount),
        fromAccount.getEmail(),
        state.getToAccountId(),
        toMembership.getId(),
        accountDisplayName(toAccount),
        toAccount.getEmail(),
        "PENDING_ACCEPTANCE",
        state.getLegalChangePayload() != null && !state.getLegalChangePayload().isEmpty(),
        state.getCreatedAt(),
        pendingTransfer.expiresInSeconds());
  }

  @Override
  @Transactional(readOnly = true)
  public OrganizationClosureEligibilityResponse checkClosureEligibility(UUID accountId) {
    OrganizationMembership membership = getActiveMembership(accountId);
    if (!membership.isRepresentative()) {
      assertOrgManager(
          membership, "Only ORG_MANAGER or representative can check closure eligibility");
    }
    return checkClosureEligibilityInternal(membership.getOrgId());
  }

  @Override
  @Transactional
  public OrganizationClosureResponse createClosureRequest(
      UUID accountId, CreateOrganizationClosureRequest request) {
    OrganizationMembership membership = getActiveMembership(accountId);
    if (!membership.isRepresentative()) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }

    Organization organization =
        organizationRepository
            .findById(membership.getOrgId())
            .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

    OrganizationClosureEligibilityResponse eligibility =
        checkClosureEligibilityInternal(organization.getId());
    if (!eligibility.isEligible()) {
      throw new BusinessException(ErrorCode.ORG_CLOSURE_NOT_ELIGIBLE);
    }

    boolean hasPending =
        organizationChangeRequestRepository.existsByOrgIdAndRequestTypeAndStatusIn(
            organization.getId(),
            ChangeRequestType.CLOSURE_REQUEST,
            List.of(ChangeRequestStatus.PENDING, ChangeRequestStatus.REVIEWING));
    if (hasPending) {
      throw new BusinessException(ErrorCode.ORG_CHANGE_REQUEST_PENDING);
    }

    Map<String, Object> payload = new LinkedHashMap<>();
    if (request != null && StringUtils.hasText(request.reason())) {
      payload.put("reason", request.reason().trim());
    } else {
      payload.put("reason", "");
    }

    OrganizationChangeRequest changeRequest =
        OrganizationChangeRequest.builder()
            .orgId(organization.getId())
            .requestedBy(accountId)
            .requestType(ChangeRequestType.CLOSURE_REQUEST)
            .status(ChangeRequestStatus.PENDING)
            .payload(payload)
            .build();

    OrganizationChangeRequest saved = organizationChangeRequestRepository.save(changeRequest);

    log.info(
        "Created organization closure request {} for org {} by representative account {}",
        saved.getId(),
        organization.getId(),
        accountId);

    return new OrganizationClosureResponse(
        saved.getId(),
        saved.getOrgId(),
        saved.getRequestType(),
        saved.getStatus(),
        saved.getCreatedAt());
  }

  private OrganizationClosureEligibilityResponse checkClosureEligibilityInternal(UUID orgId) {
    List<OrganizationClosureEligibilityReason> reasons = new ArrayList<>();
    try {
      if (organizationConstraintGrpcAdapter.hasUnfinishedEvents(orgId)) {
        reasons.add(
            OrganizationClosureEligibilityReason.of(
                "HAS_UNFINISHED_EVENTS",
                "Wait for all events to finish before closing the organization"));
      }
      if (organizationConstraintGrpcAdapter.hasUnsettledPayouts(orgId)) {
        reasons.add(
            OrganizationClosureEligibilityReason.of(
                "HAS_UNSETTLED_PAYOUTS",
                "Wait for all payouts to be settled before closing the organization"));
      }
      if (organizationConstraintGrpcAdapter.hasUnpaidDebts(orgId)) {
        reasons.add(
            OrganizationClosureEligibilityReason.of(
                "HAS_UNPAID_DEBTS",
                "Wait for all unpaid debts to be cleared before closing the organization"));
      }
    } catch (StatusRuntimeException exception) {
      log.warn(
          "Cross-service organization closure constraints are unavailable for organization {}",
          orgId);
      throw new BusinessException(ErrorCode.ORG_CONSTRAINT_CHECK_UNAVAILABLE);
    }

    return OrganizationClosureEligibilityResponse.builder()
        .eligible(reasons.isEmpty())
        .reasons(List.copyOf(reasons))
        .build();
  }

  private OrganizationMembership getActiveMembership(UUID accountId) {
    return organizationMembershipRepository
        .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
        .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));
  }

  private void assertOrgManager(OrganizationMembership membership, String errorMessage) {
    Role role =
        roleRepository
            .findById(membership.getRoleId())
            .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));
    if (!"ORG_MANAGER".equals(role.getCode())) {
      throw new ForbiddenException(errorMessage);
    }
  }

  private void assertRepresentativeOrPlatformAdmin(
      OrganizationMembership membership, UUID accountId) {
    if (membership.isRepresentative()) {
      return;
    }
    boolean isPlatformAdmin =
        platformStaffRoleRepository.findByIdAccountId(accountId).stream()
            .map(staffRole -> roleRepository.findById(staffRole.getId().getRoleId()).orElse(null))
            .filter(Objects::nonNull)
            .anyMatch(role -> "PLATFORM_ADMIN".equals(role.getCode()));
    if (!isPlatformAdmin) {
      throw new BusinessException(ErrorCode.ORG_REPRESENTATIVE_REQUIRED);
    }
  }

  private OrganizationChangeRequestResponse toChangeRequestResponse(
      OrganizationChangeRequest entity, boolean isRepresentative) {
    Map<String, Object> sanitizedPayload = null;
    if (entity.getPayload() != null) {
      sanitizedPayload = new LinkedHashMap<>(entity.getPayload());
      if (sanitizedPayload.containsKey("bankAccountNoEnc")) {
        Object encObj = sanitizedPayload.remove("bankAccountNoEnc");
        if (encObj instanceof String enc && StringUtils.hasText(enc)) {
          String decrypted = encryptionService.decrypt(enc);
          if (isRepresentative) {
            sanitizedPayload.put("bankAccountNo", decrypted);
          } else {
            sanitizedPayload.put("bankAccountNo", encryptionService.mask(decrypted, 4));
          }
        }
      }
      if (sanitizedPayload.containsKey("idCardNumberEnc")) {
        Object encObj = sanitizedPayload.remove("idCardNumberEnc");
        if (encObj instanceof String enc && StringUtils.hasText(enc)) {
          String decrypted = encryptionService.decrypt(enc);
          if (isRepresentative) {
            sanitizedPayload.put("idCardNumber", decrypted);
          } else {
            sanitizedPayload.put("idCardNumber", encryptionService.mask(decrypted, 4));
          }
        }
      }
    }

    return new OrganizationChangeRequestResponse(
        entity.getId(),
        entity.getId(),
        entity.getOrgId(),
        entity.getRequestedBy(),
        entity.getRequestType(),
        entity.getStatus(),
        sanitizedPayload,
        entity.getNote(),
        entity.getClaimedBy(),
        entity.getClaimedAt(),
        entity.getReviewedBy(),
        entity.getReviewedAt(),
        entity.getCreatedAt(),
        entity.getUpdatedAt());
  }

  private String generateOtpCode() {
    if (StringUtils.hasText(fixedOtpCode)) {
      return fixedOtpCode;
    }
    return String.format("%06d", secureRandom.nextInt(1_000_000));
  }

  private void validateSupportingDocumentPayload(
      UUID organizationId, Map<String, Object> legalChangePayload) {
    Object supportingDocumentKeys = legalChangePayload.get("supportingDocumentKeys");
    if (supportingDocumentKeys == null) {
      return;
    }
    if (!(supportingDocumentKeys instanceof List<?> keys)) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
    organizationDocumentStorage.validateSupportingDocumentKeys(organizationId, keys);
  }

  private void saveTransferState(RepresentativeTransferState state) {
    String transferKey = TRANSFER_PREFIX + state.getTransferId();
    String fromIndexKey = transferAccountIndexKey(state.getFromAccountId());
    String toIndexKey = transferAccountIndexKey(state.getToAccountId());
    try {
      saveValue(transferKey, state, TRANSFER_EXPIRY_SECONDS);
      redisService.sAdd(fromIndexKey, state.getTransferId());
      redisService.sAdd(toIndexKey, state.getTransferId());
      Boolean fromExpiry =
          redisService.expire(fromIndexKey, TRANSFER_EXPIRY_SECONDS, TimeUnit.SECONDS);
      Boolean toExpiry = redisService.expire(toIndexKey, TRANSFER_EXPIRY_SECONDS, TimeUnit.SECONDS);
      if (!Boolean.TRUE.equals(fromExpiry) || !Boolean.TRUE.equals(toExpiry)) {
        throw new IllegalStateException("Failed to expire representative transfer indexes");
      }
    } catch (RuntimeException exception) {
      deleteTransferStateQuietly(state);
      throw exception;
    }
  }

  private PendingTransfer readIndexedTransfer(
      UUID accountId, OrganizationMembership callerMembership, String transferId) {
    String transferKey = TRANSFER_PREFIX + transferId;
    Object rawState = redisService.get(transferKey);
    if (rawState == null) {
      redisService.sRem(transferAccountIndexKey(accountId), transferId);
      return null;
    }

    RepresentativeTransferState state;
    try {
      state = deserialize(rawState, RepresentativeTransferState.class);
    } catch (RuntimeException exception) {
      log.warn("Discarding malformed representative transfer index entry {}", transferId);
      redisService.delete(transferKey);
      redisService.sRem(transferAccountIndexKey(accountId), transferId);
      return null;
    }

    boolean accountIsParticipant =
        accountId.equals(state.getFromAccountId()) || accountId.equals(state.getToAccountId());
    Long remainingTtl = redisService.getExpire(transferKey);
    if (!accountIsParticipant
        || !callerMembership.getOrgId().equals(state.getOrgId())
        || remainingTtl == null
        || remainingTtl <= 0
        || state.getCreatedAt() == null) {
      deleteTransferStateQuietly(state);
      return null;
    }
    return new PendingTransfer(state, remainingTtl);
  }

  private void registerInitiationRollbackCleanup(RepresentativeTransferState state) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCompletion(int status) {
            if (status == STATUS_ROLLED_BACK) {
              deleteTransferStateQuietly(state);
            }
          }
        });
  }

  private void registerAcceptedTransferCleanup(RepresentativeTransferState state) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      deleteTransferStateQuietly(state);
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCommit() {
            deleteTransferStateQuietly(state);
          }
        });
  }

  private void deleteTransferStateQuietly(RepresentativeTransferState state) {
    try {
      redisService.delete(TRANSFER_PREFIX + state.getTransferId());
    } catch (RuntimeException exception) {
      log.warn(
          "Failed to delete representative transfer state {}", state.getTransferId(), exception);
    }
    try {
      redisService.sRem(transferAccountIndexKey(state.getFromAccountId()), state.getTransferId());
    } catch (RuntimeException exception) {
      log.warn(
          "Failed to delete representative transfer sender index {}",
          state.getTransferId(),
          exception);
    }
    try {
      redisService.sRem(transferAccountIndexKey(state.getToAccountId()), state.getTransferId());
    } catch (RuntimeException exception) {
      log.warn(
          "Failed to delete representative transfer recipient index {}",
          state.getTransferId(),
          exception);
    }
  }

  private String transferAccountIndexKey(UUID accountId) {
    return TRANSFER_ACCOUNT_INDEX_PREFIX + accountId;
  }

  private String accountDisplayName(Account account) {
    if (StringUtils.hasText(account.getFullName())) {
      return account.getFullName();
    }
    return account.getDisplayName();
  }

  private void saveValue(String key, Object value, long ttlSeconds) {
    try {
      String json = objectMapper.writeValueAsString(value);
      redisService.setWithTTL(key, json, ttlSeconds, TimeUnit.SECONDS);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException("Failed to serialize Redis value", exception);
    }
  }

  private <T> T deserialize(Object raw, Class<T> clazz) {
    try {
      return objectMapper.readValue(raw.toString(), clazz);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException("Failed to deserialize Redis value", exception);
    }
  }

  private String decryptOrNull(String encrypted) {
    if (encrypted == null || encrypted.isBlank()) {
      return null;
    }
    return encryptionService.decrypt(encrypted);
  }

  private String decryptAndMaskOrNull(String encrypted) {
    if (encrypted == null || encrypted.isBlank()) {
      return null;
    }
    String decrypted = encryptionService.decrypt(encrypted);
    return encryptionService.mask(decrypted, 4);
  }

  private String resolveLogoUrl(String logoKey) {
    if (logoKey == null || logoKey.isBlank()) {
      return null;
    }
    return objectStorageService.createPresignedDownloadUrl(logoKey, presignedUrlExpiry);
  }

  private record PendingTransfer(RepresentativeTransferState state, long expiresInSeconds) {}
}
