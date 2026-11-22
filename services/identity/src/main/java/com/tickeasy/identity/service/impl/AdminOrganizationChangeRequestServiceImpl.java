package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.dto.request.AdminOrganizationChangeRequestQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestSummaryResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse.Reviewer;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizerApplicationRejectionReason;
import com.tickeasy.identity.model.enums.ReviewAssigneeFilter;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminOrganizationChangeRequestService;
import com.tickeasy.identity.service.OrganizationChangeRequestEventFactory;
import com.tickeasy.identity.service.OrganizationLegalChangeFields;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.ReviewSlaCalculator;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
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
import org.springframework.beans.factory.annotation.Value;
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
 * Review decisions write the change request, the audit entry and, for decisions the representative
 * must hear about, the outbox event in one transaction, so none of them can exist without the
 * others. An approval also writes the organization in that transaction.
 */
@Slf4j
@Service
public class AdminOrganizationChangeRequestServiceImpl
    implements AdminOrganizationChangeRequestService {

  private static final String ORG_MANAGER = "ORG_MANAGER";
  private static final char LIKE_ESCAPE = '!';
  private static final Set<ChangeRequestStatus> OPEN_STATUSES =
      Set.of(ChangeRequestStatus.PENDING, ChangeRequestStatus.REVIEWING);

  /** Legal data can change while the organization operates or is suspended, never once closed. */
  private static final Set<OrganizationStatus> CHANGEABLE_ORGANIZATION_STATUSES =
      Set.of(OrganizationStatus.ACTIVE, OrganizationStatus.SUSPENDED);

  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogService auditLogService;
  private final OrganizationChangeRequestRepository changeRequestRepository;
  private final OrganizationRepository organizationRepository;
  private final OrganizationMembershipRepository membershipRepository;
  private final AccountRepository accountRepository;
  private final RoleRepository roleRepository;
  private final OrganizationLegalChangeFields legalChangeFields;
  private final OrganizationChangeRequestEventFactory eventFactory;
  private final OutboxWriter outboxWriter;
  private final ReviewSlaCalculator slaCalculator;
  private final Duration supplementDeadline;
  private final TransactionTemplate transactionTemplate;
  private final TransactionTemplate readOnlyTransactionTemplate;

  public AdminOrganizationChangeRequestServiceImpl(
      PlatformStaffService platformStaffService,
      AdminAuditLogService auditLogService,
      OrganizationChangeRequestRepository changeRequestRepository,
      OrganizationRepository organizationRepository,
      OrganizationMembershipRepository membershipRepository,
      AccountRepository accountRepository,
      RoleRepository roleRepository,
      OrganizationLegalChangeFields legalChangeFields,
      OrganizationChangeRequestEventFactory eventFactory,
      OutboxWriter outboxWriter,
      ReviewSlaCalculator slaCalculator,
      PlatformTransactionManager transactionManager,
      @Value("${tickeasy.admin.supplement-deadline-days:14}") int supplementDeadlineDays) {
    this.platformStaffService = platformStaffService;
    this.auditLogService = auditLogService;
    this.changeRequestRepository = changeRequestRepository;
    this.organizationRepository = organizationRepository;
    this.membershipRepository = membershipRepository;
    this.accountRepository = accountRepository;
    this.roleRepository = roleRepository;
    this.legalChangeFields = legalChangeFields;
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
  public PageResponse<AdminOrganizationChangeRequestSummaryResponse> listChangeRequests(
      UUID staffAccountId, AdminOrganizationChangeRequestQuery query, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);
    if (query.submittedFrom() != null
        && query.submittedTo() != null
        && query.submittedFrom().isAfter(query.submittedTo())) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_TIME_RANGE_INVALID);
    }

    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(), pageRequest.getSize(), toSort(query.sort()));
    Page<OrganizationChangeRequest> page =
        changeRequestRepository.findAll(matching(query, staffAccountId), pageable);

    Map<UUID, Organization> organizations = loadOrganizations(page.getContent());
    Map<UUID, String> accountNames = loadAccountNames(page.getContent());
    Instant now = Instant.now();
    List<AdminOrganizationChangeRequestSummaryResponse> content = new ArrayList<>();
    for (OrganizationChangeRequest changeRequest : page.getContent()) {
      content.add(
          toSummary(changeRequest, organizations.get(changeRequest.getOrgId()), accountNames, now));
    }
    return PageResponse.of(
        content, pageRequest.getPage(), pageRequest.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional(readOnly = true)
  public AdminOrganizationChangeRequestDetailResponse getChangeRequest(
      UUID staffAccountId, UUID changeRequestId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizationChangeRequest changeRequest = requireLegalChange(changeRequestId);
    Organization organization = requireOrganization(changeRequest.getOrgId());
    Account requester = accountRepository.findById(changeRequest.getRequestedBy()).orElse(null);
    Map<UUID, String> accountNames = loadAccountNames(List.of(changeRequest));
    return toDetail(changeRequest, organization, requester, accountNames, Instant.now());
  }

  /**
   * Runs the claim in its own transaction. When the version check fails, the winning claim may be
   * the caller's own duplicate request (a double click); a fresh read then answers it like a repeat
   * claim instead of reporting another admin.
   */
  @Override
  public AdminOrganizationChangeRequestSummaryResponse claim(
      UUID staffAccountId, UUID changeRequestId) {
    try {
      return transactionTemplate.execute(
          status -> claimInTransaction(staffAccountId, changeRequestId));
    } catch (BusinessException exception) {
      if (exception.getErrorCode() != ErrorCode.ADMIN_ORG_CHANGE_ALREADY_CLAIMED) {
        throw exception;
      }
      AdminOrganizationChangeRequestSummaryResponse heldByCaller =
          readOnlyTransactionTemplate.execute(
              status -> {
                OrganizationChangeRequest changeRequest = requireLegalChange(changeRequestId);
                boolean claimedByCaller =
                    changeRequest.getStatus() == ChangeRequestStatus.REVIEWING
                        && staffAccountId.equals(changeRequest.getClaimedBy());
                return claimedByCaller ? toSummary(changeRequest) : null;
              });
      if (heldByCaller != null) {
        return heldByCaller;
      }
      throw exception;
    }
  }

  private AdminOrganizationChangeRequestSummaryResponse claimInTransaction(
      UUID staffAccountId, UUID changeRequestId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizationChangeRequest changeRequest = requireLegalChange(changeRequestId);

    if (changeRequest.getStatus() == ChangeRequestStatus.REVIEWING) {
      if (staffAccountId.equals(changeRequest.getClaimedBy())) {
        return toSummary(changeRequest);
      }
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_ALREADY_CLAIMED);
    }
    if (changeRequest.getStatus() != ChangeRequestStatus.PENDING) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_INVALID_STATE);
    }

    changeRequest.setStatus(ChangeRequestStatus.REVIEWING);
    changeRequest.setClaimedBy(staffAccountId);
    changeRequest.setClaimedAt(Instant.now());
    // A concurrent claim that committed first bumped the version, so this update matches no row.
    saveWithVersionCheck(changeRequest, ErrorCode.ADMIN_ORG_CHANGE_ALREADY_CLAIMED);

    audit(staffAccountId, AdminAuditAction.CLAIMED, changeRequest, null, null);
    log.info("Organization change request {} claimed by {}", changeRequestId, staffAccountId);
    return toSummary(changeRequest);
  }

  @Override
  @Transactional
  public AdminOrganizationChangeRequestSummaryResponse release(
      UUID staffAccountId, UUID changeRequestId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizationChangeRequest changeRequest =
        requireClaimedByCaller(changeRequestId, staffAccountId);

    changeRequest.setStatus(ChangeRequestStatus.PENDING);
    changeRequest.setClaimedBy(null);
    changeRequest.setClaimedAt(null);
    saveWithVersionCheck(changeRequest, ErrorCode.ADMIN_ORG_CHANGE_CONCURRENT_UPDATE);

    audit(staffAccountId, AdminAuditAction.RELEASED, changeRequest, null, null);
    log.info("Organization change request {} released by {}", changeRequestId, staffAccountId);
    return toSummary(changeRequest);
  }

  /**
   * The organization row is locked so a profile edit or another approval cannot interleave with the
   * copy of the proposed data. The requester must still be the active representative: only the
   * representative may change legal data (account-authorization-business.md 3.5), and a request
   * left behind by a former representative must not take effect.
   */
  @Override
  @Transactional
  public AdminOrganizationChangeRequestSummaryResponse approve(
      UUID staffAccountId, UUID changeRequestId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizationChangeRequest changeRequest =
        requireClaimedByCaller(changeRequestId, staffAccountId);
    Organization organization = lockChangeableOrganization(changeRequest.getOrgId());
    Account requester = requireActiveRepresentative(organization, changeRequest.getRequestedBy());

    Map<String, Object> payload = changeRequest.getPayload();
    String proposedTaxCode = legalChangeFields.proposedTaxCode(payload);
    if (proposedTaxCode != null && !proposedTaxCode.equals(organization.getTaxCode())) {
      throw new BusinessException(ErrorCode.ORG_TAX_CODE_CHANGE_FORBIDDEN);
    }
    List<String> changedFields = legalChangeFields.changedFields(organization, payload);
    boolean payoutAccountChanged = legalChangeFields.touchesPayoutAccount(changedFields);

    legalChangeFields.apply(organization, payload);
    try {
      organizationRepository.saveAndFlush(organization);
    } catch (OptimisticLockingFailureException exception) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_CONCURRENT_UPDATE);
    }

    Instant now = Instant.now();
    changeRequest.setStatus(ChangeRequestStatus.APPROVED);
    changeRequest.setReviewedBy(staffAccountId);
    changeRequest.setReviewedAt(now);
    changeRequest.setClaimedBy(null);
    changeRequest.setClaimedAt(null);
    changeRequest.setSupplementFields(null);
    changeRequest.setSupplementDeadlineAt(null);
    changeRequest.setRejectionReason(null);
    changeRequest.setNote(null);
    changeRequest.setAppliedFields(changedFields);
    saveWithVersionCheck(changeRequest, ErrorCode.ADMIN_ORG_CHANGE_CONCURRENT_UPDATE);

    List<String> managerEmails =
        payoutAccountChanged ? activeManagerEmails(organization.getId()) : List.of();
    outboxWriter.write(
        eventFactory.legalChangeApproved(
            changeRequest,
            organization,
            requester,
            changedFields,
            payoutAccountChanged,
            managerEmails));

    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("organizationId", organization.getId().toString());
    metadata.put("changedFields", changedFields);
    metadata.put("payoutAccountChanged", payoutAccountChanged);
    audit(staffAccountId, AdminAuditAction.APPROVED, changeRequest, null, metadata);
    log.info(
        "Organization change request {} approved by {}; organization {} fields {}",
        changeRequestId,
        staffAccountId,
        organization.getId(),
        changedFields);
    return toSummary(changeRequest, organization, loadAccountNames(List.of(changeRequest)), now);
  }

  @Override
  @Transactional
  public AdminOrganizationChangeRequestSummaryResponse requestSupplement(
      UUID staffAccountId,
      UUID changeRequestId,
      CreateOrganizationChangeSupplementRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    List<String> fields = normalizeSupplementFields(request.fields());
    String note = normalizeNote(request.note());
    OrganizationChangeRequest changeRequest =
        requireClaimedByCaller(changeRequestId, staffAccountId);
    Organization organization = requireOrganization(changeRequest.getOrgId());
    Account requester = requireAccount(changeRequest.getRequestedBy());

    Instant now = Instant.now();
    changeRequest.setStatus(ChangeRequestStatus.NEED_INFO);
    changeRequest.setSupplementFields(fields);
    changeRequest.setSupplementDeadlineAt(now.plus(supplementDeadline));
    changeRequest.setNote(note);
    changeRequest.setRejectionReason(null);
    changeRequest.setReviewedBy(staffAccountId);
    changeRequest.setReviewedAt(now);
    changeRequest.setClaimedBy(null);
    changeRequest.setClaimedAt(null);
    saveWithVersionCheck(changeRequest, ErrorCode.ADMIN_ORG_CHANGE_CONCURRENT_UPDATE);

    outboxWriter.write(eventFactory.supplementRequested(changeRequest, organization, requester));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("organizationId", organization.getId().toString());
    metadata.put("fields", fields);
    metadata.put("supplementDeadlineAt", changeRequest.getSupplementDeadlineAt().toString());
    audit(staffAccountId, AdminAuditAction.SUPPLEMENT_REQUESTED, changeRequest, note, metadata);
    log.info(
        "Supplement requested on organization change request {} by {}",
        changeRequestId,
        staffAccountId);
    return toSummary(changeRequest, organization, loadAccountNames(List.of(changeRequest)), now);
  }

  @Override
  @Transactional
  public AdminOrganizationChangeRequestSummaryResponse reject(
      UUID staffAccountId, UUID changeRequestId, CreateOrganizationChangeRejectionRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    OrganizerApplicationRejectionReason reason =
        OrganizerApplicationRejectionReason.valueOf(request.reason());
    String note = normalizeNote(request.note());
    OrganizationChangeRequest changeRequest =
        requireClaimedByCaller(changeRequestId, staffAccountId);
    Organization organization = requireOrganization(changeRequest.getOrgId());
    Account requester = requireAccount(changeRequest.getRequestedBy());

    Instant now = Instant.now();
    changeRequest.setStatus(ChangeRequestStatus.REJECTED);
    changeRequest.setRejectionReason(reason);
    changeRequest.setNote(note);
    changeRequest.setReviewedBy(staffAccountId);
    changeRequest.setReviewedAt(now);
    changeRequest.setClaimedBy(null);
    changeRequest.setClaimedAt(null);
    changeRequest.setSupplementFields(null);
    changeRequest.setSupplementDeadlineAt(null);
    saveWithVersionCheck(changeRequest, ErrorCode.ADMIN_ORG_CHANGE_CONCURRENT_UPDATE);

    outboxWriter.write(eventFactory.legalChangeRejected(changeRequest, organization, requester));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("organizationId", organization.getId().toString());
    metadata.put("reason", reason.name());
    audit(staffAccountId, AdminAuditAction.REJECTED, changeRequest, note, metadata);
    log.info(
        "Organization change request {} rejected by {}: {}",
        changeRequestId,
        staffAccountId,
        reason);
    return toSummary(changeRequest, organization, loadAccountNames(List.of(changeRequest)), now);
  }

  /** Closure requests share the table but follow another flow, so they are not found here. */
  private OrganizationChangeRequest requireLegalChange(UUID changeRequestId) {
    return changeRequestRepository
        .findById(changeRequestId)
        .filter(found -> found.getRequestType() == ChangeRequestType.LEGAL_AND_BANK_CHANGE)
        .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_NOT_FOUND));
  }

  private OrganizationChangeRequest requireClaimedByCaller(
      UUID changeRequestId, UUID staffAccountId) {
    OrganizationChangeRequest changeRequest = requireLegalChange(changeRequestId);
    if (changeRequest.getStatus() != ChangeRequestStatus.REVIEWING) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_INVALID_STATE);
    }
    if (!staffAccountId.equals(changeRequest.getClaimedBy())) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_CLAIM_REQUIRED);
    }
    return changeRequest;
  }

  /** The foreign key guarantees the row; a missing one is a data error, not a business case. */
  private Organization requireOrganization(UUID organizationId) {
    return organizationRepository
        .findById(organizationId)
        .orElseThrow(
            () -> new IllegalStateException("Organization " + organizationId + " is missing"));
  }

  private Account requireAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .orElseThrow(() -> new IllegalStateException("Account " + accountId + " is missing"));
  }

  private Organization lockChangeableOrganization(UUID organizationId) {
    Organization organization =
        organizationRepository
            .findByIdForUpdate(organizationId)
            .orElseThrow(
                () -> new IllegalStateException("Organization " + organizationId + " is missing"));
    if (organization.getVerificationStatus() != VerificationStatus.APPROVED
        || !CHANGEABLE_ORGANIZATION_STATUSES.contains(organization.getStatus())) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_ORGANIZATION_UNAVAILABLE);
    }
    return organization;
  }

  private Account requireActiveRepresentative(Organization organization, UUID requesterId) {
    boolean representative =
        isActiveRepresentative(
            membershipRepository
                .findByOrgIdAndAccountId(organization.getId(), requesterId)
                .orElse(null));
    Account requester = requireAccount(requesterId);
    if (!representative || requester.getStatus() != AccountStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_REQUESTER_NOT_REPRESENTATIVE);
    }
    return requester;
  }

  private boolean isActiveRepresentative(OrganizationMembership membership) {
    return membership != null
        && membership.getStatus() == MembershipStatus.ACTIVE
        && membership.isRepresentative();
  }

  /** Every active ORG_MANAGER must hear about a new payout account. */
  private List<String> activeManagerEmails(UUID organizationId) {
    Role managerRole =
        roleRepository
            .findByCode(ORG_MANAGER)
            .orElseThrow(() -> new IllegalStateException("Role ORG_MANAGER is not seeded"));
    Set<UUID> managerIds = new HashSet<>();
    for (OrganizationMembership membership : membershipRepository.findByOrgId(organizationId)) {
      if (membership.getStatus() == MembershipStatus.ACTIVE
          && managerRole.getId().equals(membership.getRoleId())) {
        managerIds.add(membership.getAccountId());
      }
    }
    Set<String> emails = new LinkedHashSet<>();
    for (Account manager : accountRepository.findAllById(managerIds)) {
      if (manager.getEmail() != null && !manager.getEmail().isBlank()) {
        emails.add(manager.getEmail());
      }
    }
    return List.copyOf(emails);
  }

  /**
   * Flushes now so a stale version surfaces here as a business error instead of at commit.
   * Hibernate marks the transaction rollback-only, and the thrown exception rolls it back.
   */
  private void saveWithVersionCheck(
      OrganizationChangeRequest changeRequest, ErrorCode conflictCode) {
    try {
      changeRequestRepository.saveAndFlush(changeRequest);
    } catch (OptimisticLockingFailureException exception) {
      throw new BusinessException(conflictCode);
    }
  }

  /** Trims, drops duplicates keeping the order, and rejects names the representative cannot fix. */
  private List<String> normalizeSupplementFields(List<String> fields) {
    Set<String> normalized = new LinkedHashSet<>();
    for (String field : fields) {
      String name = field.trim();
      if (!OrganizationLegalChangeFields.SUPPLEMENTABLE_FIELDS.contains(name)) {
        throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_SUPPLEMENT_FIELDS_INVALID);
      }
      normalized.add(name);
    }
    return List.copyOf(normalized);
  }

  private String normalizeNote(String note) {
    String trimmed = note.trim();
    if (trimmed.isEmpty()) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CHANGE_NOTE_INVALID);
    }
    return trimmed;
  }

  private void audit(
      UUID staffAccountId,
      AdminAuditAction action,
      OrganizationChangeRequest changeRequest,
      String note,
      Map<String, Object> metadata) {
    auditLogService.record(
        staffAccountId,
        action,
        AdminAuditTargetType.ORGANIZATION_CHANGE_REQUEST,
        changeRequest.getId().toString(),
        note,
        metadata);
  }

  private Specification<OrganizationChangeRequest> matching(
      AdminOrganizationChangeRequestQuery query, UUID staffAccountId) {
    return (root, criteriaQuery, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      predicates.add(
          builder.equal(root.get("requestType"), ChangeRequestType.LEGAL_AND_BANK_CHANGE));
      if (query.status() != null) {
        predicates.add(builder.equal(root.get("status"), query.status()));
      }
      if (query.organizationId() != null) {
        predicates.add(builder.equal(root.get("orgId"), query.organizationId()));
      }
      String term = query.q() == null ? "" : query.q().trim();
      if (!term.isEmpty()) {
        String contains = "%" + escapeLike(term.toLowerCase(Locale.ROOT)) + "%";
        String prefix = escapeLike(term) + "%";
        Subquery<UUID> organizationIds = criteriaQuery.subquery(UUID.class);
        Root<Organization> organization = organizationIds.from(Organization.class);
        organizationIds
            .select(organization.get("id"))
            .where(
                builder.or(
                    builder.like(
                        builder.lower(organization.get("legalName")), contains, LIKE_ESCAPE),
                    builder.like(
                        builder.lower(organization.get("displayName")), contains, LIKE_ESCAPE),
                    builder.like(organization.get("taxCode"), prefix, LIKE_ESCAPE)));
        predicates.add(root.get("orgId").in(organizationIds));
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
        predicates.add(builder.greaterThanOrEqualTo(root.get("createdAt"), query.submittedFrom()));
      }
      if (query.submittedTo() != null) {
        predicates.add(builder.lessThan(root.get("createdAt"), query.submittedTo()));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
  }

  /** Oldest submission first by default, which is also the order of SLA deadlines. */
  private Sort toSort(String sort) {
    boolean descending = sort != null && sort.startsWith("-");
    Sort.Order order = descending ? Sort.Order.desc("createdAt") : Sort.Order.asc("createdAt");
    return Sort.by(order, Sort.Order.asc("id"));
  }

  private Map<UUID, Organization> loadOrganizations(List<OrganizationChangeRequest> requests) {
    Set<UUID> organizationIds = new HashSet<>();
    for (OrganizationChangeRequest changeRequest : requests) {
      organizationIds.add(changeRequest.getOrgId());
    }
    Map<UUID, Organization> organizations = new HashMap<>();
    for (Organization organization : organizationRepository.findAllById(organizationIds)) {
      organizations.put(organization.getId(), organization);
    }
    return organizations;
  }

  /** Display names of requesters and reviewers. */
  private Map<UUID, String> loadAccountNames(List<OrganizationChangeRequest> requests) {
    Set<UUID> accountIds = new HashSet<>();
    for (OrganizationChangeRequest changeRequest : requests) {
      accountIds.add(changeRequest.getRequestedBy());
      if (changeRequest.getClaimedBy() != null) {
        accountIds.add(changeRequest.getClaimedBy());
      }
      if (changeRequest.getReviewedBy() != null) {
        accountIds.add(changeRequest.getReviewedBy());
      }
    }
    Map<UUID, String> names = new HashMap<>();
    for (Account account : accountRepository.findAllById(accountIds)) {
      names.put(account.getId(), displayNameOf(account));
    }
    return names;
  }

  private AdminOrganizationChangeRequestSummaryResponse toSummary(
      OrganizationChangeRequest changeRequest) {
    return toSummary(
        changeRequest,
        requireOrganization(changeRequest.getOrgId()),
        loadAccountNames(List.of(changeRequest)),
        Instant.now());
  }

  private AdminOrganizationChangeRequestSummaryResponse toSummary(
      OrganizationChangeRequest changeRequest,
      Organization organization,
      Map<UUID, String> accountNames,
      Instant now) {
    List<String> changedFields = changedFields(changeRequest, organization);
    Instant slaDueAt = slaDueAt(changeRequest);
    return new AdminOrganizationChangeRequestSummaryResponse(
        changeRequest.getId(),
        changeRequest.getStatus(),
        legalChangeFields.changeType(changedFields),
        changedFields,
        changeRequest.getOrgId(),
        organization == null ? null : organization.getLegalName(),
        organization == null ? null : organization.getDisplayName(),
        organization == null ? null : organization.getTaxCode(),
        reviewer(changeRequest.getRequestedBy(), accountNames),
        changeRequest.getCreatedAt(),
        slaDueAt,
        slaDueAt != null && slaDueAt.isBefore(now),
        reviewer(changeRequest.getClaimedBy(), accountNames),
        changeRequest.getClaimedAt(),
        reviewer(changeRequest.getReviewedBy(), accountNames),
        changeRequest.getSupplementDeadlineAt(),
        changeRequest.getUpdatedAt());
  }

  private AdminOrganizationChangeRequestDetailResponse toDetail(
      OrganizationChangeRequest changeRequest,
      Organization organization,
      Account requester,
      Map<UUID, String> accountNames,
      Instant now) {
    List<String> changedFields = changedFields(changeRequest, organization);
    Instant slaDueAt = slaDueAt(changeRequest);
    AdminOrganizationChangeRequestDetailResponse.Requester requesterResponse = null;
    if (requester != null) {
      boolean representative =
          isActiveRepresentative(
              membershipRepository
                  .findByOrgIdAndAccountId(organization.getId(), requester.getId())
                  .orElse(null));
      requesterResponse =
          new AdminOrganizationChangeRequestDetailResponse.Requester(
              requester.getId(),
              requester.getEmail(),
              requester.getFullName(),
              requester.getDisplayName(),
              requester.getPhone(),
              requester.getStatus(),
              representative);
    }
    Map<String, Object> payload = changeRequest.getPayload();
    Object reason = payload == null ? null : payload.get(OrganizationLegalChangeFields.REASON);
    return new AdminOrganizationChangeRequestDetailResponse(
        changeRequest.getId(),
        changeRequest.getStatus(),
        legalChangeFields.changeType(changedFields),
        changedFields,
        new AdminOrganizationChangeRequestDetailResponse.Organization(
            organization.getId(),
            organization.getDisplayName(),
            organization.getOrgType(),
            organization.getStatus(),
            organization.getContactEmail()),
        requesterResponse,
        legalChangeFields.current(organization),
        legalChangeFields.proposed(organization, payload),
        reason == null || reason.toString().isBlank() ? null : reason.toString(),
        documentTypes(payload),
        changeRequest.getCreatedAt(),
        slaDueAt,
        slaDueAt != null && slaDueAt.isBefore(now),
        reviewer(changeRequest.getClaimedBy(), accountNames),
        changeRequest.getClaimedAt(),
        changeRequest.getSupplementFields(),
        changeRequest.getSupplementDeadlineAt(),
        changeRequest.getNote(),
        changeRequest.getRejectionReason(),
        reviewer(changeRequest.getReviewedBy(), accountNames),
        changeRequest.getReviewedAt(),
        changeRequest.getCreatedAt(),
        changeRequest.getUpdatedAt());
  }

  /**
   * Once approved, the proposal equals the organization's data, so the fields recorded at approval
   * are the answer; open and refused requests compare with the data in effect today.
   */
  private List<String> changedFields(
      OrganizationChangeRequest changeRequest, Organization organization) {
    if (changeRequest.getStatus() == ChangeRequestStatus.APPROVED) {
      return changeRequest.getAppliedFields() == null
          ? List.of()
          : changeRequest.getAppliedFields();
    }
    if (organization == null) {
      return List.of();
    }
    return legalChangeFields.changedFields(organization, changeRequest.getPayload());
  }

  /** The SLA runs only while the request waits for a staff decision. */
  private Instant slaDueAt(OrganizationChangeRequest changeRequest) {
    if (!OPEN_STATUSES.contains(changeRequest.getStatus())
        || changeRequest.getCreatedAt() == null) {
      return null;
    }
    return slaCalculator.dueAt(changeRequest.getCreatedAt());
  }

  /** Document ids accepted by the admin document view for ORGANIZATION_CHANGE_REQUEST records. */
  private List<String> documentTypes(Map<String, Object> payload) {
    List<String> types = new ArrayList<>();
    if (payload == null) {
      return types;
    }
    addIfPresent(types, "ID_CARD_FRONT", payload.get("idCardFrontKey"));
    addIfPresent(types, "ID_CARD_BACK", payload.get("idCardBackKey"));
    addIfPresent(types, "BUSINESS_LICENSE", payload.get("businessLicenseKey"));
    if (payload.get(OrganizationLegalChangeFields.SUPPORTING_DOCUMENT_KEYS)
        instanceof List<?> supportingKeys) {
      int position = 0;
      for (Object supportingKey : supportingKeys) {
        if (supportingKey instanceof String key && !key.isBlank()) {
          position++;
          types.add("SUPPORTING_DOCUMENT_" + position);
        }
      }
    }
    return types;
  }

  private void addIfPresent(List<String> types, String documentId, Object key) {
    if (key instanceof String value && !value.isBlank()) {
      types.add(documentId);
    }
  }

  private Reviewer reviewer(UUID accountId, Map<UUID, String> accountNames) {
    return accountId == null ? null : new Reviewer(accountId, accountNames.get(accountId));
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
}
