package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.model.dto.request.AdminOrganizationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationContentRemovalRequest;
import com.tickeasy.identity.model.dto.request.ReactivateOrganizationRequest;
import com.tickeasy.identity.model.dto.request.ReassignOrganizationRepresentativeRequest;
import com.tickeasy.identity.model.dto.request.SuspendOrganizationRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationContentRemovalResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationPayoutAccountResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationPersonResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationSummaryResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationSuspensionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationContentRemoval;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.OrganizationSuspension;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationDisplayField;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.OrganizationSuspensionStatus;
import com.tickeasy.identity.model.enums.SagaStepStatus;
import com.tickeasy.identity.model.mapper.OrganizerSensitiveDataMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationContentRemovalRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.OrganizationSuspensionRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminOrganizationService;
import com.tickeasy.identity.service.OrganizationAdminEventFactory;
import com.tickeasy.identity.service.PlatformStaffService;
import jakarta.persistence.criteria.Predicate;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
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
import org.springframework.transaction.annotation.Transactional;

/**
 * Every action locks the organization row first, so two staff members acting on the same
 * organization are serialized, and writes the change, its audit entry and its outbox event in one
 * transaction.
 */
@Slf4j
@Service
public class AdminOrganizationServiceImpl implements AdminOrganizationService {

  private static final String ORG_MANAGER = "ORG_MANAGER";
  private static final char LIKE_ESCAPE = '!';

  private final PlatformStaffService platformStaffService;
  private final AdminAuditLogService auditLogService;
  private final OrganizationRepository organizationRepository;
  private final OrganizationMembershipRepository membershipRepository;
  private final OrganizationSuspensionRepository suspensionRepository;
  private final OrganizationContentRemovalRepository contentRemovalRepository;
  private final AccountRepository accountRepository;
  private final RoleRepository roleRepository;
  private final OrganizerSensitiveDataMapper sensitiveDataMapper;
  private final ObjectStorageService objectStorageService;
  private final OrganizationAdminEventFactory eventFactory;
  private final OutboxWriter outboxWriter;
  private final Duration presignedUrlExpiry;

  public AdminOrganizationServiceImpl(
      PlatformStaffService platformStaffService,
      AdminAuditLogService auditLogService,
      OrganizationRepository organizationRepository,
      OrganizationMembershipRepository membershipRepository,
      OrganizationSuspensionRepository suspensionRepository,
      OrganizationContentRemovalRepository contentRemovalRepository,
      AccountRepository accountRepository,
      RoleRepository roleRepository,
      OrganizerSensitiveDataMapper sensitiveDataMapper,
      ObjectStorageService objectStorageService,
      OrganizationAdminEventFactory eventFactory,
      OutboxWriter outboxWriter,
      @Value("${tickeasy.storage.minio.presigned-url-expiry:15m}") Duration presignedUrlExpiry) {
    this.platformStaffService = platformStaffService;
    this.auditLogService = auditLogService;
    this.organizationRepository = organizationRepository;
    this.membershipRepository = membershipRepository;
    this.suspensionRepository = suspensionRepository;
    this.contentRemovalRepository = contentRemovalRepository;
    this.accountRepository = accountRepository;
    this.roleRepository = roleRepository;
    this.sensitiveDataMapper = sensitiveDataMapper;
    this.objectStorageService = objectStorageService;
    this.eventFactory = eventFactory;
    this.outboxWriter = outboxWriter;
    this.presignedUrlExpiry = presignedUrlExpiry;
  }

  @Override
  @Transactional(readOnly = true)
  public PageResponse<AdminOrganizationSummaryResponse> listOrganizations(
      UUID staffAccountId, AdminOrganizationQuery query, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);

    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(), pageRequest.getSize(), toSort(query.sort()));
    Page<Organization> page = organizationRepository.findAll(matching(query), pageable);

    Map<UUID, Account> representatives = loadRepresentatives(page.getContent());
    List<AdminOrganizationSummaryResponse> content = new ArrayList<>();
    for (Organization organization : page.getContent()) {
      Account representative = representatives.get(organization.getId());
      content.add(toSummary(organization, representative));
    }
    return PageResponse.of(
        content, pageRequest.getPage(), pageRequest.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional(readOnly = true)
  public AdminOrganizationDetailResponse getOrganization(UUID staffAccountId, UUID organizationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization organization = requireManageable(organizationRepository.findById(organizationId));
    return toDetail(organization);
  }

  @Override
  @Transactional(readOnly = true)
  public List<AdminOrganizationMemberResponse> listMembers(
      UUID staffAccountId, UUID organizationId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Organization organization = requireManageable(organizationRepository.findById(organizationId));
    return loadMembers(organization.getId());
  }

  @Override
  @Transactional
  public AdminOrganizationDetailResponse suspend(
      UUID staffAccountId, UUID organizationId, SuspendOrganizationRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    String reason = requireText(request.reason(), ErrorCode.ADMIN_ORG_REASON_INVALID);
    Organization organization = lockManageable(organizationId);
    if (organization.getStatus() == OrganizationStatus.SUSPENDED) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_ALREADY_SUSPENDED);
    }
    if (organization.getStatus() != OrganizationStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_STATUS_INVALID);
    }

    organization.setStatus(OrganizationStatus.SUSPENDED);
    saveOrganization(organization);
    OrganizationSuspension suspension =
        OrganizationSuspension.builder()
            .id(UUID.randomUUID())
            .orgId(organization.getId())
            .status(OrganizationSuspensionStatus.IN_FORCE)
            .reason(reason)
            .suspendedBy(staffAccountId)
            .suspendedAt(Instant.now())
            .salesPauseStatus(SagaStepStatus.PENDING)
            .build();
    suspensionRepository.save(suspension);

    List<Account> managers = loadActiveManagers(organization.getId());
    outboxWriter.write(eventFactory.suspended(organization, suspension, managers));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("suspensionId", suspension.getId().toString());
    audit(staffAccountId, AdminAuditAction.ORGANIZATION_SUSPENDED, organization, reason, metadata);
    log.info("Organization {} suspended by {}", organizationId, staffAccountId);
    return toDetail(organization);
  }

  @Override
  @Transactional
  public AdminOrganizationDetailResponse reactivate(
      UUID staffAccountId, UUID organizationId, ReactivateOrganizationRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    String reason = requireText(request.reason(), ErrorCode.ADMIN_ORG_REASON_INVALID);
    Organization organization = lockManageable(organizationId);
    if (organization.getStatus() != OrganizationStatus.SUSPENDED) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_NOT_SUSPENDED);
    }
    OrganizationSuspension suspension =
        suspensionRepository
            .findByOrgIdAndStatus(organizationId, OrganizationSuspensionStatus.IN_FORCE)
            .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ORG_NOT_SUSPENDED));

    organization.setStatus(OrganizationStatus.ACTIVE);
    saveOrganization(organization);
    suspension.setStatus(OrganizationSuspensionStatus.LIFTED);
    suspension.setLiftedReason(reason);
    suspension.setLiftedBy(staffAccountId);
    suspension.setLiftedAt(Instant.now());
    suspension.setSalesResumeStatus(SagaStepStatus.PENDING);
    suspensionRepository.save(suspension);

    List<Account> managers = loadActiveManagers(organization.getId());
    outboxWriter.write(eventFactory.reactivated(organization, suspension, managers));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("suspensionId", suspension.getId().toString());
    audit(
        staffAccountId, AdminAuditAction.ORGANIZATION_REACTIVATED, organization, reason, metadata);
    log.info("Organization {} reactivated by {}", organizationId, staffAccountId);
    return toDetail(organization);
  }

  @Override
  @Transactional
  public AdminOrganizationDetailResponse reassignRepresentative(
      UUID staffAccountId, UUID organizationId, ReassignOrganizationRepresentativeRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    String note = requireText(request.note(), ErrorCode.ADMIN_ORG_REPRESENTATIVE_NOTE_INVALID);
    Organization organization = lockManageable(organizationId);

    List<OrganizationMembership> members =
        membershipRepository.findByOrgIdAndStatus(organizationId, MembershipStatus.ACTIVE);
    OrganizationMembership target = findMembership(members, request.accountId());
    if (target == null || !isOrgManager(target)) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE);
    }
    if (target.isRepresentative()) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_REPRESENTATIVE_UNCHANGED);
    }
    Optional<Account> targetAccount = accountRepository.findById(request.accountId());
    if (targetAccount.isEmpty() || targetAccount.get().getStatus() != AccountStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_REPRESENTATIVE_NOT_ELIGIBLE);
    }

    OrganizationMembership previous = findRepresentative(members);
    UUID previousAccountId = null;
    if (previous != null) {
      previousAccountId = previous.getAccountId();
      previous.setRepresentative(false);
      membershipRepository.saveAndFlush(previous);
    }
    target.setRepresentative(true);
    membershipRepository.saveAndFlush(target);

    List<Account> managers = loadActiveManagers(organizationId);
    outboxWriter.write(
        eventFactory.representativeReassigned(
            organization,
            previousAccountId,
            target.getAccountId(),
            staffAccountId,
            Instant.now(),
            managers));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put(
        "previousRepresentativeAccountId",
        previousAccountId == null ? null : previousAccountId.toString());
    metadata.put("newRepresentativeAccountId", target.getAccountId().toString());
    audit(staffAccountId, AdminAuditAction.REPRESENTATIVE_REASSIGNED, organization, note, metadata);
    log.info(
        "Representative of organization {} moved to {} by {}",
        organizationId,
        target.getAccountId(),
        staffAccountId);
    return toDetail(organization);
  }

  /**
   * Taking down the display name falls back to the legal name, as the public pages do when an
   * organization has no display name.
   */
  @Override
  @Transactional
  public AdminOrganizationDetailResponse removeContent(
      UUID staffAccountId, UUID organizationId, CreateOrganizationContentRemovalRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    String reason = requireText(request.reason(), ErrorCode.ADMIN_ORG_CONTENT_REASON_INVALID);
    OrganizationDisplayField field = OrganizationDisplayField.valueOf(request.field());
    Organization organization = lockManageable(organizationId);

    String removedValue = takeDown(organization, field);
    saveOrganization(organization);
    OrganizationContentRemoval removal =
        OrganizationContentRemoval.builder()
            .id(UUID.randomUUID())
            .orgId(organizationId)
            .field(field)
            .reason(reason)
            .removedValue(removedValue)
            .removedBy(staffAccountId)
            .removedAt(Instant.now())
            .build();
    contentRemovalRepository.save(removal);

    List<Account> managers = loadActiveManagers(organizationId);
    outboxWriter.write(eventFactory.contentRemoved(organization, removal, managers));
    Map<String, Object> metadata = new LinkedHashMap<>();
    metadata.put("field", field.name());
    metadata.put("removalId", removal.getId().toString());
    audit(staffAccountId, AdminAuditAction.CONTENT_REMOVED, organization, reason, metadata);
    log.info("Organization {} {} taken down by {}", organizationId, field, staffAccountId);
    return toDetail(organization);
  }

  @Override
  @Transactional
  public void confirmSalesStep(UUID suspensionId, boolean resume, int affectedEventCount) {
    Optional<OrganizationSuspension> found = suspensionRepository.findById(suspensionId);
    if (found.isEmpty()) {
      log.warn("Ignoring sales confirmation of unknown suspension {}", suspensionId);
      return;
    }
    OrganizationSuspension suspension = found.get();
    Instant now = Instant.now();
    if (resume) {
      suspension.setSalesResumeStatus(SagaStepStatus.CONFIRMED);
      suspension.setSalesResumedEventCount(affectedEventCount);
      suspension.setSalesResumedAt(now);
    } else {
      suspension.setSalesPauseStatus(SagaStepStatus.CONFIRMED);
      suspension.setSalesPausedEventCount(affectedEventCount);
      suspension.setSalesPausedAt(now);
    }
    suspensionRepository.save(suspension);
    log.info(
        "Suspension {} {} confirmed by Catalog for {} events",
        suspensionId,
        resume ? "resume" : "pause",
        affectedEventCount);
  }

  /** Clears the field and returns what the public saw before; the logo returns its key. */
  private String takeDown(Organization organization, OrganizationDisplayField field) {
    String removed;
    switch (field) {
      case DISPLAY_NAME -> {
        removed = organization.getDisplayName();
        if (isBlank(removed) || removed.equals(organization.getLegalName())) {
          throw new BusinessException(ErrorCode.ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE);
        }
        organization.setDisplayName(organization.getLegalName());
      }
      case LOGO -> {
        removed = organization.getLogoKey();
        if (isBlank(removed)) {
          throw new BusinessException(ErrorCode.ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE);
        }
        organization.setLogoKey(null);
      }
      case DESCRIPTION -> {
        removed = organization.getDescription();
        if (isBlank(removed)) {
          throw new BusinessException(ErrorCode.ADMIN_ORG_CONTENT_NOTHING_TO_REMOVE);
        }
        organization.setDescription(null);
      }
      default -> throw new BusinessException(ErrorCode.ADMIN_ORG_CONTENT_FIELD_INVALID);
    }
    return removed;
  }

  /** Only organizations that finished approval are managed here; applications are not. */
  private Organization requireManageable(Optional<Organization> found) {
    Organization organization =
        found.orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ORG_NOT_FOUND));
    if (organization.getStatus() == OrganizationStatus.INACTIVE) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_NOT_FOUND);
    }
    return organization;
  }

  private Organization lockManageable(UUID organizationId) {
    return requireManageable(organizationRepository.findByIdForUpdate(organizationId));
  }

  private void saveOrganization(Organization organization) {
    try {
      organizationRepository.saveAndFlush(organization);
    } catch (OptimisticLockingFailureException exception) {
      throw new BusinessException(ErrorCode.ADMIN_ORG_CONCURRENT_UPDATE);
    }
  }

  private String requireText(String value, ErrorCode errorCode) {
    String trimmed = value == null ? "" : value.trim();
    if (trimmed.isEmpty()) {
      throw new BusinessException(errorCode);
    }
    return trimmed;
  }

  private void audit(
      UUID staffAccountId,
      AdminAuditAction action,
      Organization organization,
      String note,
      Map<String, Object> metadata) {
    auditLogService.record(
        staffAccountId,
        action,
        AdminAuditTargetType.ORGANIZATION,
        organization.getId().toString(),
        note,
        metadata);
  }

  private Specification<Organization> matching(AdminOrganizationQuery query) {
    return (root, criteriaQuery, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      predicates.add(builder.notEqual(root.get("status"), OrganizationStatus.INACTIVE));
      if (query.status() != null) {
        predicates.add(builder.equal(root.get("status"), query.status()));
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
                builder.like(root.get("taxCode"), prefix, LIKE_ESCAPE)));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
  }

  private Sort toSort(String sort) {
    String value = sort == null || sort.isBlank() ? "legalName" : sort;
    boolean descending = value.startsWith("-");
    String property = descending ? value.substring(1) : value;
    Sort.Order order = descending ? Sort.Order.desc(property) : Sort.Order.asc(property);
    return Sort.by(order, Sort.Order.asc("id"));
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

  /** Representative account of each organization, keyed by organization id. */
  private Map<UUID, Account> loadRepresentatives(List<Organization> organizations) {
    List<UUID> organizationIds = new ArrayList<>();
    for (Organization organization : organizations) {
      organizationIds.add(organization.getId());
    }
    List<OrganizationMembership> memberships =
        membershipRepository.findByOrgIdInAndStatusAndIsRepresentativeTrue(
            organizationIds, MembershipStatus.ACTIVE);
    Set<UUID> accountIds = new HashSet<>();
    for (OrganizationMembership membership : memberships) {
      accountIds.add(membership.getAccountId());
    }
    Map<UUID, Account> accounts = loadAccounts(accountIds);
    Map<UUID, Account> representatives = new HashMap<>();
    for (OrganizationMembership membership : memberships) {
      representatives.put(membership.getOrgId(), accounts.get(membership.getAccountId()));
    }
    return representatives;
  }

  private Map<UUID, Account> loadAccounts(Set<UUID> accountIds) {
    Map<UUID, Account> accounts = new HashMap<>();
    for (Account account : accountRepository.findAllById(accountIds)) {
      accounts.put(account.getId(), account);
    }
    return accounts;
  }

  private List<AdminOrganizationMemberResponse> loadMembers(UUID organizationId) {
    List<OrganizationMembership> memberships =
        membershipRepository.findByOrgIdAndStatus(organizationId, MembershipStatus.ACTIVE);
    Set<UUID> accountIds = new HashSet<>();
    Set<UUID> roleIds = new HashSet<>();
    for (OrganizationMembership membership : memberships) {
      accountIds.add(membership.getAccountId());
      roleIds.add(membership.getRoleId());
    }
    Map<UUID, Account> accounts = loadAccounts(accountIds);
    Map<UUID, String> roleCodes = new HashMap<>();
    for (Role role : roleRepository.findAllById(roleIds)) {
      roleCodes.put(role.getId(), role.getCode());
    }

    List<AdminOrganizationMemberResponse> members = new ArrayList<>();
    for (OrganizationMembership membership : memberships) {
      Account account = accounts.get(membership.getAccountId());
      members.add(
          new AdminOrganizationMemberResponse(
              membership.getId(),
              membership.getAccountId(),
              account == null ? null : displayNameOf(account),
              account == null ? null : account.getEmail(),
              roleCodes.get(membership.getRoleId()),
              membership.isRepresentative(),
              membership.getJoinedAt()));
    }
    Comparator<AdminOrganizationMemberResponse> representativeFirst =
        Comparator.comparing(AdminOrganizationMemberResponse::representative).reversed();
    members.sort(representativeFirst.thenComparing(AdminOrganizationMemberResponse::joinedAt));
    return members;
  }

  /** Active ORG_MANAGER accounts, who hear about every admin action on their organization. */
  private List<Account> loadActiveManagers(UUID organizationId) {
    Role managerRole =
        roleRepository
            .findByCode(ORG_MANAGER)
            .orElseThrow(() -> new IllegalStateException("Role ORG_MANAGER is not seeded"));
    Set<UUID> accountIds = new HashSet<>();
    List<OrganizationMembership> memberships =
        membershipRepository.findByOrgIdAndStatus(organizationId, MembershipStatus.ACTIVE);
    for (OrganizationMembership membership : memberships) {
      if (managerRole.getId().equals(membership.getRoleId())) {
        accountIds.add(membership.getAccountId());
      }
    }
    return accountRepository.findAllById(accountIds);
  }

  private OrganizationMembership findMembership(
      List<OrganizationMembership> members, UUID accountId) {
    for (OrganizationMembership member : members) {
      if (member.getAccountId().equals(accountId)) {
        return member;
      }
    }
    return null;
  }

  private OrganizationMembership findRepresentative(List<OrganizationMembership> members) {
    for (OrganizationMembership member : members) {
      if (member.isRepresentative()) {
        return member;
      }
    }
    return null;
  }

  private boolean isOrgManager(OrganizationMembership membership) {
    Role role = roleRepository.findById(membership.getRoleId()).orElse(null);
    return role != null && ORG_MANAGER.equals(role.getCode());
  }

  private AdminOrganizationSummaryResponse toSummary(
      Organization organization, Account representative) {
    return new AdminOrganizationSummaryResponse(
        organization.getId(),
        organization.getLegalName(),
        organization.getDisplayName(),
        organization.getTaxCode(),
        organization.getOrgType(),
        person(representative),
        organization.getPlatformFeeRateBp(),
        organization.getStatus(),
        organization.getCreatedAt());
  }

  private AdminOrganizationDetailResponse toDetail(Organization organization) {
    UUID organizationId = organization.getId();
    List<AdminOrganizationMemberResponse> members = loadMembers(organizationId);
    List<OrganizationSuspension> suspensions =
        suspensionRepository.findByOrgIdOrderBySuspendedAtDesc(organizationId);
    List<OrganizationContentRemoval> removals =
        contentRemovalRepository.findByOrgIdOrderByRemovedAtDesc(organizationId);

    Set<UUID> actorIds = new HashSet<>();
    if (organization.getPlatformFeeUpdatedBy() != null) {
      actorIds.add(organization.getPlatformFeeUpdatedBy());
    }
    for (OrganizationSuspension suspension : suspensions) {
      actorIds.add(suspension.getSuspendedBy());
      if (suspension.getLiftedBy() != null) {
        actorIds.add(suspension.getLiftedBy());
      }
    }
    for (OrganizationContentRemoval removal : removals) {
      actorIds.add(removal.getRemovedBy());
    }
    Map<UUID, Account> actors = loadAccounts(actorIds);

    List<AdminOrganizationSuspensionResponse> suspensionResponses = new ArrayList<>();
    AdminOrganizationSuspensionResponse inForce = null;
    for (OrganizationSuspension suspension : suspensions) {
      AdminOrganizationSuspensionResponse response = toSuspensionResponse(suspension, actors);
      suspensionResponses.add(response);
      if (suspension.getStatus() == OrganizationSuspensionStatus.IN_FORCE) {
        inForce = response;
      }
    }
    List<AdminOrganizationContentRemovalResponse> removalResponses = new ArrayList<>();
    for (OrganizationContentRemoval removal : removals) {
      removalResponses.add(
          new AdminOrganizationContentRemovalResponse(
              removal.getId(),
              removal.getField(),
              removal.getReason(),
              removal.getRemovedAt(),
              person(actors.get(removal.getRemovedBy()))));
    }

    AdminOrganizationPersonResponse representative = null;
    for (AdminOrganizationMemberResponse member : members) {
      if (member.representative()) {
        representative =
            new AdminOrganizationPersonResponse(member.accountId(), member.name(), member.email());
      }
    }
    return new AdminOrganizationDetailResponse(
        organizationId,
        organization.getStatus(),
        organization.getOrgType(),
        organization.getLegalName(),
        organization.getDisplayName(),
        organization.getTaxCode(),
        organization.getAddress(),
        organization.getCityCode(),
        organization.getLegalRepresentativeName(),
        organization.getContactEmail(),
        organization.getContactPhone(),
        logoUrl(organization.getLogoKey()),
        organization.getDescription(),
        payoutAccount(organization),
        representative,
        members,
        organization.getPlatformFeeRateBp(),
        organization.getPlatformFeeNote(),
        organization.getPlatformFeeUpdatedAt(),
        person(actors.get(organization.getPlatformFeeUpdatedBy())),
        inForce,
        suspensionResponses,
        removalResponses,
        organization.getVerifiedAt(),
        organization.getCreatedAt(),
        organization.getUpdatedAt());
  }

  private AdminOrganizationSuspensionResponse toSuspensionResponse(
      OrganizationSuspension suspension, Map<UUID, Account> actors) {
    return new AdminOrganizationSuspensionResponse(
        suspension.getId(),
        suspension.getStatus(),
        suspension.getReason(),
        person(actors.get(suspension.getSuspendedBy())),
        suspension.getSuspendedAt(),
        suspension.getSalesPauseStatus(),
        suspension.getSalesPausedEventCount(),
        suspension.getSalesPausedAt(),
        suspension.getLiftedReason(),
        person(actors.get(suspension.getLiftedBy())),
        suspension.getLiftedAt(),
        suspension.getSalesResumeStatus(),
        suspension.getSalesResumedEventCount(),
        suspension.getSalesResumedAt());
  }

  private AdminOrganizationPayoutAccountResponse payoutAccount(Organization organization) {
    if (organization.getBankAccountNoEnc() == null) {
      return null;
    }
    return new AdminOrganizationPayoutAccountResponse(
        organization.getBankCode(),
        organization.getBankName(),
        sensitiveDataMapper.decryptAndMask(organization.getBankAccountNoEnc()),
        organization.getBankAccountHolder());
  }

  private String logoUrl(String logoKey) {
    if (isBlank(logoKey)) {
      return null;
    }
    return objectStorageService.createPresignedDownloadUrl(logoKey, presignedUrlExpiry);
  }

  private AdminOrganizationPersonResponse person(Account account) {
    if (account == null) {
      return null;
    }
    return new AdminOrganizationPersonResponse(
        account.getId(), displayNameOf(account), account.getEmail());
  }

  private String displayNameOf(Account account) {
    if (!isBlank(account.getDisplayName())) {
      return account.getDisplayName();
    }
    if (!isBlank(account.getFullName())) {
      return account.getFullName();
    }
    return account.getEmail();
  }

  private boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
