package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationRequest;
import com.tickeasy.identity.model.dto.request.OrganizerApplicationSubmitRequest;
import com.tickeasy.identity.model.dto.response.OrganizerApplicationResponse;
import com.tickeasy.identity.model.dto.response.OrganizerDocumentResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizerDocumentType;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizerApplicationMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.OrganizerApplicationChangePolicy;
import com.tickeasy.identity.service.OrganizerApplicationService;
import com.tickeasy.identity.service.OrganizerApplicationSubmissionPolicy;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.storage.OrganizerDocumentStorage;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class OrganizerApplicationServiceImpl implements OrganizerApplicationService {

  private static final String LIVE_OWNER_CONSTRAINT = "ux_organizations_live_owner";
  private static final String LIVE_TAX_CODE_CONSTRAINT = "ux_organizations_live_tax_code";
  private static final List<VerificationStatus> ACTIVE_APPLICATION_STATUSES =
      List.of(
          VerificationStatus.DRAFT,
          VerificationStatus.PENDING,
          VerificationStatus.REVIEWING,
          VerificationStatus.NEED_INFO,
          VerificationStatus.APPROVED);
  private static final List<VerificationStatus> RESERVED_TAX_CODE_STATUSES =
      List.of(
          VerificationStatus.PENDING,
          VerificationStatus.REVIEWING,
          VerificationStatus.NEED_INFO,
          VerificationStatus.APPROVED);

  private final AccountRepository accountRepository;
  private final OrganizationRepository organizationRepository;
  private final OrganizationMembershipRepository organizationMembershipRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final OrganizerApplicationMapper organizerApplicationMapper;
  private final OrganizerApplicationChangePolicy changePolicy;
  private final OrganizerApplicationSubmissionPolicy submissionPolicy;
  private final OrganizerDocumentStorage documentStorage;
  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogService auditLogService;

  @Override
  @Transactional
  public OrganizerApplicationResponse create(UUID accountId, OrganizerApplicationRequest request) {
    lockAccount(accountId);
    rejectIneligibleOwner(accountId);
    normalize(request);

    Organization application = organizerApplicationMapper.toEntity(request, accountId);
    try {
      organizationRepository.saveAndFlush(application);
    } catch (DataIntegrityViolationException exception) {
      if (hasConstraint(exception, LIVE_OWNER_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.ORG_APP_ALREADY_IN_ORGANIZATION);
      }
      throw exception;
    }
    return organizerApplicationMapper.toResponse(application);
  }

  @Override
  @Transactional(readOnly = true)
  public OrganizerApplicationResponse getCurrent(UUID accountId) {
    return organizerApplicationMapper.toResponse(requireCurrent(accountId));
  }

  @Override
  @Transactional
  public OrganizerApplicationResponse updateCurrent(
      UUID accountId, OrganizerApplicationRequest request) {
    Organization application = requireCurrent(accountId);
    requireEditable(application);
    normalize(request);
    changePolicy.validateUpdate(application, request);
    organizerApplicationMapper.updateEntity(request, application);
    organizationRepository.saveAndFlush(application);
    return organizerApplicationMapper.toResponse(application);
  }

  @Override
  @Transactional
  public OrganizerApplicationResponse submitCurrent(
      UUID accountId, OrganizerApplicationSubmitRequest request) {
    lockAccount(accountId);
    Organization application = requireCurrentForUpdate(accountId);
    Instant submittedAt = Instant.now();

    submissionPolicy.validateState(application, submittedAt);
    rejectActiveMembership(accountId);
    submissionPolicy.validateCompleteness(application, request);
    rejectReservedTaxCode(application);

    UUID previousReviewer = previousReviewerFor(application);
    if (previousReviewer != null) {
      // A resubmission goes back to the reviewer who asked for the supplement, if still active
      // (account-authorization-business.md 3.4); they may release it to the queue.
      application.setVerificationStatus(VerificationStatus.REVIEWING);
      application.setClaimedBy(previousReviewer);
      application.setClaimedAt(submittedAt);
    } else {
      application.setVerificationStatus(VerificationStatus.PENDING);
      application.setClaimedBy(null);
      application.setClaimedAt(null);
    }
    application.setSubmittedAt(submittedAt);
    application.setContractVersion(request.contractVersion().trim());
    application.setContractAcceptedAt(submittedAt);
    try {
      organizationRepository.saveAndFlush(application);
    } catch (DataIntegrityViolationException exception) {
      if (hasConstraint(exception, LIVE_TAX_CODE_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.ORG_APP_TAX_CODE_EXISTS);
      }
      throw exception;
    }
    if (previousReviewer != null) {
      auditLogService.record(
          null,
          AdminAuditAction.ASSIGNED,
          AdminAuditTargetType.ORGANIZER_APPLICATION,
          application.getId().toString(),
          null,
          Map.of("assignedTo", previousReviewer.toString(), "reason", "RESUBMISSION"));
    }
    return organizerApplicationMapper.toResponse(application);
  }

  /** The staff member who requested the supplement, when this is a resubmission they can take. */
  private UUID previousReviewerFor(Organization application) {
    if (application.getVerificationStatus() != VerificationStatus.NEED_INFO) {
      return null;
    }
    UUID reviewer = application.getVerifiedBy();
    return reviewer != null && platformStaffService.isActiveStaff(reviewer) ? reviewer : null;
  }

  @Override
  @Transactional
  public OrganizerDocumentResponse uploadDocument(
      UUID accountId, OrganizerDocumentType documentType, MultipartFile file) {
    Organization application = findEditableCurrent(accountId);
    if (application != null) {
      changePolicy.validateDocument(application, documentType);
    }

    String documentKey = documentStorage.upload(accountId, documentType, file);
    if (application == null) {
      return new OrganizerDocumentResponse(documentKey, documentType);
    }

    try {
      String previousKey =
          organizerApplicationMapper.assignDocument(documentType, documentKey, application);
      organizationRepository.saveAndFlush(application);
      deleteAfterCommit(previousKey);
      return new OrganizerDocumentResponse(documentKey, documentType);
    } catch (RuntimeException exception) {
      documentStorage.deleteQuietly(documentKey);
      throw exception;
    }
  }

  private void lockAccount(UUID accountId) {
    accountRepository
        .findByIdForUpdate(accountId)
        .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
  }

  private void rejectIneligibleOwner(UUID accountId) {
    if (!platformStaffRoleRepository.findByIdAccountId(accountId).isEmpty()) {
      throw new BusinessException(ErrorCode.ORG_APP_PLATFORM_STAFF_FORBIDDEN);
    }
    if (organizationMembershipRepository.existsByAccountIdAndStatus(
            accountId, MembershipStatus.ACTIVE)
        || organizationRepository.existsByOwnerAccountIdAndVerificationStatusIn(
            accountId, ACTIVE_APPLICATION_STATUSES)) {
      throw new BusinessException(ErrorCode.ORG_APP_ALREADY_IN_ORGANIZATION);
    }
  }

  private Organization requireCurrent(UUID accountId) {
    return organizationRepository
        .findFirstByOwnerAccountIdOrderByCreatedAtDesc(accountId)
        .orElseThrow(() -> new ResourceNotFoundException("Organizer application not found"));
  }

  private Organization requireCurrentForUpdate(UUID accountId) {
    Organization current = requireCurrent(accountId);
    return organizationRepository
        .findByIdForUpdate(current.getId())
        .orElseThrow(() -> new ResourceNotFoundException("Organizer application not found"));
  }

  private Organization findEditableCurrent(UUID accountId) {
    return organizationRepository
        .findFirstByOwnerAccountIdOrderByCreatedAtDesc(accountId)
        .filter(this::isEditable)
        .orElse(null);
  }

  private void requireEditable(Organization application) {
    if (!isEditable(application)) {
      throw new BusinessException(ErrorCode.ORG_APP_INVALID_STATE);
    }
  }

  private void rejectActiveMembership(UUID accountId) {
    if (organizationMembershipRepository.existsByAccountIdAndStatus(
        accountId, MembershipStatus.ACTIVE)) {
      throw new BusinessException(ErrorCode.ORG_APP_ALREADY_IN_ORGANIZATION);
    }
  }

  private void rejectReservedTaxCode(Organization application) {
    if (organizationRepository.existsByTaxCodeAndVerificationStatusInAndStatusNotAndIdNot(
        application.getTaxCode(),
        RESERVED_TAX_CODE_STATUSES,
        OrganizationStatus.CLOSED,
        application.getId())) {
      throw new BusinessException(ErrorCode.ORG_APP_TAX_CODE_EXISTS);
    }
  }

  private boolean isEditable(Organization application) {
    return application.getVerificationStatus() == VerificationStatus.DRAFT
        || application.getVerificationStatus() == VerificationStatus.NEED_INFO;
  }

  private boolean hasConstraint(DataIntegrityViolationException exception, String constraintName) {
    Throwable cause = exception;
    while (cause != null) {
      if (cause instanceof ConstraintViolationException constraintViolation
          && constraintName.equalsIgnoreCase(constraintViolation.getConstraintName())) {
        return true;
      }
      cause = cause.getCause();
    }
    return false;
  }

  private void deleteAfterCommit(String previousKey) {
    if (previousKey == null) {
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCommit() {
            documentStorage.deleteQuietly(previousKey);
          }
        });
  }

  private void normalize(OrganizerApplicationRequest request) {
    request.setDisplayName(trim(request.getDisplayName()));
    request.setDescription(trim(request.getDescription()));
    request.setLegalName(trim(request.getLegalName()));
    request.setTaxCode(trim(request.getTaxCode()));
    request.setAddress(trim(request.getAddress()));
    request.setCityCode(trim(request.getCityCode()));
    request.setLegalRepresentativeName(trim(request.getLegalRepresentativeName()));
    request.setIdCardNumber(trim(request.getIdCardNumber()));
    request.setBankCode(trim(request.getBankCode()));
    request.setBankName(trim(request.getBankName()));
    request.setBankAccountNo(trim(request.getBankAccountNo()));
    request.setBankAccountHolder(trim(request.getBankAccountHolder()));
    request.setContactEmail(lowercase(request.getContactEmail()));
    request.setContactPhone(trim(request.getContactPhone()));
    rejectBlank(request.getDisplayName());
    rejectBlank(request.getLegalName());
    rejectBlank(request.getAddress());
    rejectBlank(request.getCityCode());
    rejectBlank(request.getLegalRepresentativeName());
    rejectBlank(request.getBankCode());
    rejectBlank(request.getBankName());
    rejectBlank(request.getBankAccountHolder());
  }

  private String trim(String value) {
    return value == null ? null : value.trim();
  }

  private String lowercase(String value) {
    String trimmedValue = trim(value);
    return trimmedValue == null ? null : trimmedValue.toLowerCase(Locale.ROOT);
  }

  private void rejectBlank(String value) {
    if (value != null && value.isEmpty()) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
  }
}
