package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.request.AdminOrganizerApplicationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse.Reviewer;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import com.tickeasy.identity.model.enums.ReviewAssigneeFilter;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.model.mapper.OrganizerSensitiveDataMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminOrganizerApplicationService;
import com.tickeasy.identity.service.OrganizerApplicationChangePolicy;
import com.tickeasy.identity.service.OrganizerApplicationEventFactory;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.ReviewSlaCalculator;
import jakarta.persistence.criteria.Predicate;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Review decisions write the application, the audit entry and, for decisions the applicant must
 * hear about, the outbox event in one transaction, so none of them can exist without the others.
 */
@Slf4j
@Service
public class AdminOrganizerApplicationServiceImpl implements AdminOrganizerApplicationService {

  private static final String ORG_MANAGER = "ORG_MANAGER";
  private static final String ACTIVE_MEMBERSHIP_CONSTRAINT = "ux_memberships_account_active";
  private static final char LIKE_ESCAPE = '!';
  private static final Set<VerificationStatus> OPEN_STATUSES =
      Set.of(VerificationStatus.PENDING, VerificationStatus.REVIEWING);

  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogService auditLogService;
  private final OrganizationRepository organizationRepository;
  private final AccountRepository accountRepository;
  private final OrganizationMembershipRepository membershipRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final RoleRepository roleRepository;
  private final OrganizerSensitiveDataMapper sensitiveDataMapper;
  private final ObjectStorageService objectStorageService;
  private final Duration presignedUrlExpiry;
  private final OrganizerApplicationEventFactory eventFactory;
  private final OutboxWriter outboxWriter;
  private final ReviewSlaCalculator slaCalculator;
  private final Duration supplementDeadline;
  private final TransactionTemplate transactionTemplate;
  private final TransactionTemplate readOnlyTransactionTemplate;

  public AdminOrganizerApplicationServiceImpl(
      PlatformStaffService platformStaffService,
      AdminAuditLogService auditLogService,
      OrganizationRepository organizationRepository,
      AccountRepository accountRepository,
      OrganizationMembershipRepository membershipRepository,
      PlatformStaffRoleRepository platformStaffRoleRepository,
      RoleRepository roleRepository,
      OrganizerSensitiveDataMapper sensitiveDataMapper,
      ObjectStorageService objectStorageService,
      OrganizerApplicationEventFactory eventFactory,
      OutboxWriter outboxWriter,
      ReviewSlaCalculator slaCalculator,
      PlatformTransactionManager transactionManager,
      @Value("${tickeasy.admin.supplement-deadline-days:14}") int supplementDeadlineDays,
      @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}") Duration presignedUrlExpiry) {
    this.platformStaffService = platformStaffService;
    this.auditLogService = auditLogService;
    this.organizationRepository = organizationRepository;
    this.accountRepository = accountRepository;
    this.membershipRepository = membershipRepository;
    this.platformStaffRoleRepository = platformStaffRoleRepository;
    this.roleRepository = roleRepository;
    this.sensitiveDataMapper = sensitiveDataMapper;
    this.objectStorageService = objectStorageService;
    this.presignedUrlExpiry = presignedUrlExpiry;
    this.eventFactory = eventFactory;
    this.outboxWriter = outboxWriter;
    this.slaCalculator = slaCalculator;
    this.supplementDeadline = Duration.ofDays(supplementDeadlineDays);
    this.transactionTemplate = new TransactionTemplate(transactionManager);
    this.readOnlyTransactionTemplate = new TransactionTemplate(transactionManager);
    this.readOnlyTransactionTemplate.setReadOnly(true);
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<AdminOrganizerApplicationSummaryResponse> listApplications(
      UUID staffAccountId, AdminOrganizerApplicationQuery query, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);
    if (query.submittedFrom() != null
        && query.submittedTo() != null
        && query.submittedFrom().isAfter(query.submittedTo())) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_TIME_RANGE_INVALID);
    }

    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(), pageRequest.getSize(), toSort(query.sort()));
    Page<Organization> page =
        organizationRepository.findAll(matching(query, staffAccountId), pageable);

    Map<UUID, String> reviewerNames = loadReviewerNames(page.getContent());
    Instant now = Instant.now();
    List<AdminOrganizerApplicationSummaryResponse> content = new ArrayList<>();
    for (Organization application : page.getContent()) {
      content.add(toSummary(application, reviewerNames, now));
    }
    return PageResponse.of(
        content, pageRequest.getPage(), pageRequest.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional(readOnly = true)
  public AdminOrganizerApplicationDetailResponse getApplication(
      UUID staffAccountId, UUID applicationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization application = requireSubmitted(applicationId);
    Account applicant = accountRepository.findById(application.getOwnerAccountId()).orElse(null);
    Map<UUID, String> reviewerNames = loadReviewerNames(List.of(application));
    return toDetail(application, applicant, reviewerNames, Instant.now());
  }

  /**
   * Runs the claim in its own transaction. When the version check fails, the winning claim may be
   * the caller's own duplicate request (a double click); a fresh read then answers it like a repeat
   * claim instead of reporting another admin.
   */
  @Override
  public AdminOrganizerApplicationSummaryResponse claim(UUID staffAccountId, UUID applicationId) {
    try {
      return transactionTemplate.execute(
          status -> claimInTransaction(staffAccountId, applicationId));
    } catch (BusinessException exception) {
      if (exception.getErrorCode() != ErrorCode.ADMIN_ORG_APP_ALREADY_CLAIMED) {
        throw exception;
      }
      AdminOrganizerApplicationSummaryResponse heldByCaller =
          readOnlyTransactionTemplate.execute(
              status -> {
                Organization application = requireSubmitted(applicationId);
                boolean claimedByCaller =
                    application.getVerificationStatus() == VerificationStatus.REVIEWING
                        && staffAccountId.equals(application.getClaimedBy());
                return claimedByCaller ? toSummary(application) : null;
              });
      if (heldByCaller != null) {
        return heldByCaller;
      }
      throw exception;
    }
  }

  private AdminOrganizerApplicationSummaryResponse claimInTransaction(
      UUID staffAccountId, UUID applicationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization application = requireSubmitted(applicationId);

    if (application.getVerificationStatus() == VerificationStatus.REVIEWING) {
      if (staffAccountId.equals(application.getClaimedBy())) {
        return toSummary(application);
      }
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_ALREADY_CLAIMED);
    }
    if (application.getVerificationStatus() != VerificationStatus.PENDING) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_INVALID_STATE);
    }

    application.setVerificationStatus(VerificationStatus.REVIEWING);
    application.setClaimedBy(staffAccountId);
    application.setClaimedAt(Instant.now());
    // A concurrent claim that committed first bumped the version, so this update matches no row.
    saveWithVersionCheck(application, ErrorCode.ADMIN_ORG_APP_ALREADY_CLAIMED);

    audit(staffAccountId, AdminAuditAction.CLAIMED, application, null, null);
    log.info("Organizer application {} claimed by {}", applicationId, staffAccountId);
    return toSummary(application);
  }

  @Override
  @Transactional
  public AdminOrganizerApplicationSummaryResponse release(UUID staffAccountId, UUID applicationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization application = requireClaimedByCaller(applicationId, staffAccountId);

    application.setVerificationStatus(VerificationStatus.PENDING);
    application.setClaimedBy(null);
    application.setClaimedAt(null);
    saveWithVersionCheck(application, ErrorCode.ADMIN_ORG_APP_CONCURRENT_UPDATE);

    audit(staffAccountId, AdminAuditAction.RELEASED, application, null, null);
    log.info("Organizer application {} released by {}", applicationId, staffAccountId);
    return toSummary(application);
  }

  /**
   * The applicant account is locked first so an invitation acceptance cannot slip in between the
   * membership check and the new membership (account-authorization-business.md 3.1: re-check right
   * before approval). The partial unique index on active memberships is the last line of defense.
   */
  @Override
  @Transactional
  public AdminOrganizerApplicationSummaryResponse approve(UUID staffAccountId, UUID applicationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization application = requireClaimedByCaller(applicationId, staffAccountId);
    Account applicant = lockEligibleApplicant(application.getOwnerAccountId());

    Instant now = Instant.now();
    application.setVerificationStatus(VerificationStatus.APPROVED);
    application.setStatus(OrganizationStatus.ACTIVE);
    application.setVerifiedBy(staffAccountId);
    application.setVerifiedAt(now);
    application.setClaimedBy(null);
    application.setClaimedAt(null);
    application.setSupplementFields(null);
    application.setSupplementDeadlineAt(null);
    application.setVerificationNote(null);
    application.setRejectionReason(null);
    saveWithVersionCheck(application, ErrorCode.ADMIN_ORG_APP_CONCURRENT_UPDATE);

    OrganizationMembership membership = createRepresentative(application, applicant, now);
    outboxWriter.write(eventFactory.organizationApproved(application, applicant, membership));

    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("membershipId", membership.getId().toString());
    audit(staffAccountId, AdminAuditAction.APPROVED, application, null, metadata);
    log.info(
        "Organizer application {} approved by {}; membership {} created",
        applicationId,
        staffAccountId,
        membership.getId());
    return toSummary(application);
  }

  @Override
  @Transactional
  public AdminOrganizerApplicationSummaryResponse requestSupplement(
      UUID staffAccountId,
      UUID applicationId,
      CreateOrganizerApplicationSupplementRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    List<String> fields = normalizeSupplementFields(request.fields());
    String note = normalizeNote(request.note());
    Organization application = requireClaimedByCaller(applicationId, staffAccountId);
    Account applicant = requireApplicant(application.getOwnerAccountId());

    Instant now = Instant.now();
    application.setVerificationStatus(VerificationStatus.NEED_INFO);
    application.setSupplementFields(fields);
    application.setSupplementDeadlineAt(now.plus(supplementDeadline));
    application.setSupplementRemindedAt(null);
    application.setVerificationNote(note);
    application.setRejectionReason(null);
    application.setVerifiedBy(staffAccountId);
    application.setVerifiedAt(now);
    application.setClaimedBy(null);
    application.setClaimedAt(null);
    saveWithVersionCheck(application, ErrorCode.ADMIN_ORG_APP_CONCURRENT_UPDATE);

    outboxWriter.write(eventFactory.supplementRequested(application, applicant));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("fields", fields);
    metadata.put("supplementDeadlineAt", application.getSupplementDeadlineAt().toString());
    audit(staffAccountId, AdminAuditAction.SUPPLEMENT_REQUESTED, application, note, metadata);
    log.info(
        "Supplement requested on organizer application {} by {}", applicationId, staffAccountId);
    return toSummary(application);
  }

  @Override
  @Transactional
  public AdminOrganizerApplicationSummaryResponse reject(
      UUID staffAccountId, UUID applicationId, CreateOrganizerApplicationRejectionRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizerApplicationRejectionReason reason =
        OrganizerApplicationRejectionReason.valueOf(request.reason());
    String note = normalizeNote(request.note());
    Organization application = requireClaimedByCaller(applicationId, staffAccountId);
    Account applicant = requireApplicant(application.getOwnerAccountId());

    // REJECTED is final; leaving the live statuses frees the owner and tax code for a new
    // application through the partial unique indexes on organizations.
    application.setVerificationStatus(VerificationStatus.REJECTED);
    application.setRejectionReason(reason);
    application.setVerificationNote(note);
    application.setVerifiedBy(staffAccountId);
    application.setVerifiedAt(Instant.now());
    application.setClaimedBy(null);
    application.setClaimedAt(null);
    application.setSupplementFields(null);
    application.setSupplementDeadlineAt(null);
    saveWithVersionCheck(application, ErrorCode.ADMIN_ORG_APP_CONCURRENT_UPDATE);

    outboxWriter.write(eventFactory.applicationRejected(application, applicant));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("reason", reason.name());
    audit(staffAccountId, AdminAuditAction.REJECTED, application, note, metadata);
    log.info("Organizer application {} rejected by {}: {}", applicationId, staffAccountId, reason);
    return toSummary(application);
  }

  /** Drafts are not submitted yet, so staff never see them. */
  private Organization requireSubmitted(UUID applicationId) {
    return organizationRepository
        .findById(applicationId)
        .filter(found -> found.getVerificationStatus() != VerificationStatus.DRAFT)
        .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ORG_APP_NOT_FOUND));
  }

  private Organization requireClaimedByCaller(UUID applicationId, UUID staffAccountId) {
    Organization application = requireSubmitted(applicationId);
    if (application.getVerificationStatus() != VerificationStatus.REVIEWING) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_INVALID_STATE);
    }
    if (!staffAccountId.equals(application.getClaimedBy())) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_CLAIM_REQUIRED);
    }
    return application;
  }

  /**
   * Flushes now so a stale version surfaces here as a business error instead of at commit.
   * Hibernate marks the transaction rollback-only, and the thrown exception rolls it back.
   */
  private void saveWithVersionCheck(Organization application, ErrorCode conflictCode) {
    try {
      organizationRepository.saveAndFlush(application);
    } catch (OptimisticLockingFailureException exception) {
      throw new BusinessException(conflictCode);
    }
  }

  private Account requireApplicant(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ORG_APP_APPLICANT_UNAVAILABLE));
  }

  private Account lockEligibleApplicant(UUID accountId) {
    Account applicant =
        accountRepository
            .findByIdForUpdate(accountId)
            .filter(account -> account.getStatus() == AccountStatus.ACTIVE)
            .orElseThrow(
                () -> new BusinessException(ErrorCode.ADMIN_ORG_APP_APPLICANT_UNAVAILABLE));
    if (!platformStaffRoleRepository.findByIdAccountId(accountId).isEmpty()) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_APPLICANT_PLATFORM_STAFF);
    }
    if (membershipRepository.existsByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION);
    }
    return applicant;
  }

  private OrganizationMembership createRepresentative(
      Organization organization, Account applicant, Instant joinedAt) {
    Role managerRole =
        roleRepository
            .findByCode(ORG_MANAGER)
            .orElseThrow(() -> new IllegalStateException("Role ORG_MANAGER is not seeded"));
    OrganizationMembership membership =
        OrganizationMembership.builder()
            .orgId(organization.getId())
            .accountId(applicant.getId())
            .roleId(managerRole.getId())
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(joinedAt)
            .build();
    try {
      return membershipRepository.saveAndFlush(membership);
    } catch (DataIntegrityViolationException exception) {
      if (hasConstraint(exception, ACTIVE_MEMBERSHIP_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.ADMIN_ORG_APP_APPLICANT_IN_ORGANIZATION);
      }
      throw exception;
    }
  }

  /** Trims, drops duplicates keeping the order, and rejects names the applicant cannot edit. */
  private List<String> normalizeSupplementFields(List<String> fields) {
    Set<String> normalized = new LinkedHashSet<>();
    for (String field : fields) {
      String name = field.trim();
      if (!OrganizerApplicationChangePolicy.SUPPLEMENTABLE_FIELDS.contains(name)) {
        throw new BusinessException(ErrorCode.ADMIN_ORG_APP_SUPPLEMENT_FIELDS_INVALID);
      }
      normalized.add(name);
    }
    return List.copyOf(normalized);
  }

  private String normalizeNote(String note) {
    String trimmed = note.trim();
    if (trimmed.isEmpty()) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_APP_NOTE_INVALID);
    }
    return trimmed;
  }

  private void audit(
      UUID staffAccountId,
      AdminAuditAction action,
      Organization application,
      String note,
      Map<String, Object> metadata) {
    auditLogService.record(
        staffAccountId,
        action,
        AdminAuditTargetType.ORGANIZER_APPLICATION,
        application.getId().toString(),
        note,
        metadata);
  }

  private Specification<Organization> matching(
      AdminOrganizerApplicationQuery query, UUID staffAccountId) {
    return (root, criteriaQuery, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      predicates.add(builder.notEqual(root.get("verificationStatus"), VerificationStatus.DRAFT));
      if (query.status() != null) {
        predicates.add(builder.equal(root.get("verificationStatus"), query.status()));
      }
      if (query.orgType() != null) {
        predicates.add(builder.equal(root.get("orgType"), query.orgType()));
      }
      String term = query.q() == null ? "" : query.q().trim();
      if (!term.isEmpty()) {
        String contains = "%" + escapeLike(term.toLowerCase(Locale.ROOT)) + "%";
        String prefix = escapeLike(term) + "%";
        predicates.add(
            builder.or(
                builder.like(builder.lower(root.get("legalName")), contains, LIKE_ESCAPE),
                builder.like(builder.lower(root.get("displayName")), contains, LIKE_ESCAPE),
                builder.like(builder.lower(root.get("contactEmail")), contains, LIKE_ESCAPE),
                builder.like(root.get("taxCode"), prefix, LIKE_ESCAPE)));
      }
      ReviewAssigneeFilter assignee =
          query.assignee() == null ? ReviewAssigneeFilter.ALL : query.assignee();
      switch (assignee) {
        case MINE -> predicates.add(builder.equal(root.get("claimedBy"), staffAccountId));
        case OTHERS -> {
          predicates.add(builder.isNotNull(root.get("claimedBy")));
          predicates.add(builder.notEqual(root.get("claimedBy"), staffAccountId));
        }
        case UNASSIGNED -> predicates.add(builder.isNull(root.get("claimedBy")));
        case ALL -> {
          // no assignee restriction
        }
      }
      if (query.submittedFrom() != null) {
        predicates.add(
            builder.greaterThanOrEqualTo(root.get("submittedAt"), query.submittedFrom()));
      }
      if (query.submittedTo() != null) {
        predicates.add(builder.lessThan(root.get("submittedAt"), query.submittedTo()));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
  }

  /** Oldest submission first by default, which is also the order of SLA deadlines. */
  private Sort toSort(String sort) {
    String value = sort == null || sort.isBlank() ? "submittedAt" : sort;
    boolean descending = value.startsWith("-");
    String property = descending ? value.substring(1) : value;
    Sort.Order order = descending ? Sort.Order.desc(property) : Sort.Order.asc(property);
    return Sort.by(order, Sort.Order.asc("id"));
  }

  private Map<UUID, String> loadReviewerNames(List<Organization> applications) {
    Set<UUID> reviewerIds = new HashSet<>();
    for (Organization application : applications) {
      if (application.getClaimedBy() != null) {
        reviewerIds.add(application.getClaimedBy());
      }
      if (application.getVerifiedBy() != null) {
        reviewerIds.add(application.getVerifiedBy());
      }
    }
    Map<UUID, String> names = new HashMap<>();
    for (Account account : accountRepository.findAllById(reviewerIds)) {
      names.put(account.getId(), displayNameOf(account));
    }
    return names;
  }

  private AdminOrganizerApplicationSummaryResponse toSummary(Organization application) {
    return toSummary(application, loadReviewerNames(List.of(application)), Instant.now());
  }

  private AdminOrganizerApplicationSummaryResponse toSummary(
      Organization application, Map<UUID, String> reviewerNames, Instant now) {
    Instant slaDueAt = slaDueAt(application);
    return new AdminOrganizerApplicationSummaryResponse(
        application.getId(),
        application.getVerificationStatus(),
        application.getOrgType(),
        application.getLegalName(),
        application.getDisplayName(),
        application.getTaxCode(),
        application.getContactEmail(),
        application.getSubmittedAt(),
        slaDueAt,
        slaDueAt != null && slaDueAt.isBefore(now),
        reviewer(application.getClaimedBy(), reviewerNames),
        application.getClaimedAt(),
        reviewer(application.getVerifiedBy(), reviewerNames),
        application.getSupplementDeadlineAt(),
        application.getUpdatedAt());
  }

  private String logoUrl(String logoKey) {
    if (logoKey == null || logoKey.isBlank()) {
      return null;
    }
    return objectStorageService.createPresignedDownloadUrl(logoKey, presignedUrlExpiry);
  }

  private AdminOrganizerApplicationDetailResponse toDetail(
      Organization application, Account applicant, Map<UUID, String> reviewerNames, Instant now) {
    Instant slaDueAt = slaDueAt(application);
    AdminOrganizerApplicationDetailResponse.Applicant applicantResponse = null;
    if (applicant != null) {
      applicantResponse =
          new AdminOrganizerApplicationDetailResponse.Applicant(
              applicant.getId(),
              applicant.getEmail(),
              applicant.getFullName(),
              applicant.getDisplayName(),
              applicant.getPhone(),
              applicant.getStatus());
    }
    return new AdminOrganizerApplicationDetailResponse(
        application.getId(),
        application.getVerificationStatus(),
        application.getStatus(),
        application.getOrgType(),
        application.getDisplayName(),
        application.getDescription(),
        logoUrl(application.getLogoKey()),
        application.getLegalName(),
        application.getTaxCode(),
        application.getAddress(),
        application.getCityCode(),
        application.getLegalRepresentativeName(),
        sensitiveDataMapper.decrypt(application.getIdCardNumberEnc()),
        application.getBankCode(),
        application.getBankName(),
        sensitiveDataMapper.decrypt(application.getBankAccountNoEnc()),
        application.getBankAccountHolder(),
        application.getContactEmail(),
        application.getContactPhone(),
        documentTypes(application),
        application.getContractVersion(),
        application.getContractAcceptedAt(),
        applicantResponse,
        application.getSubmittedAt(),
        slaDueAt,
        slaDueAt != null && slaDueAt.isBefore(now),
        reviewer(application.getClaimedBy(), reviewerNames),
        application.getClaimedAt(),
        application.getSupplementFields(),
        application.getSupplementDeadlineAt(),
        application.getVerificationNote(),
        application.getRejectionReason(),
        reviewer(application.getVerifiedBy(), reviewerNames),
        application.getVerifiedAt(),
        application.getCreatedAt(),
        application.getUpdatedAt());
  }

  /** The SLA runs only while the application waits for a staff decision. */
  private Instant slaDueAt(Organization application) {
    if (!OPEN_STATUSES.contains(application.getVerificationStatus())
        || application.getSubmittedAt() == null) {
      return null;
    }
    return slaCalculator.dueAt(application.getSubmittedAt());
  }

  private List<String> documentTypes(Organization application) {
    List<String> types = new ArrayList<>();
    if (application.getIdCardFrontKey() != null) {
      types.add("ID_CARD_FRONT");
    }
    if (application.getIdCardBackKey() != null) {
      types.add("ID_CARD_BACK");
    }
    if (application.getBusinessLicenseKey() != null) {
      types.add("BUSINESS_LICENSE");
    }
    return types;
  }

  private Reviewer reviewer(UUID accountId, Map<UUID, String> reviewerNames) {
    return accountId == null ? null : new Reviewer(accountId, reviewerNames.get(accountId));
  }

  private String displayNameOf(Account account) {
    if (account.getDisplayName() != null && !account.getDisplayName().isBlank()) {
      return account.getDisplayName();
    }
    if (account.getFullName() != null && !account.getFullName().isBlank()) {
      return account.getFullName();
    }
    return account.getEmail();
  }

  /** Escapes LIKE wildcards so the term is matched literally. */
  private String escapeLike(String value) {
    StringBuilder escaped = new StringBuilder(value.length());
    for (char character : value.toCharArray()) {
      if (character == LIKE_ESCAPE || character == '%' || character == '_') {
        escaped.append(LIKE_ESCAPE);
      }
      escaped.append(character);
    }
    return escaped.toString();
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
}
