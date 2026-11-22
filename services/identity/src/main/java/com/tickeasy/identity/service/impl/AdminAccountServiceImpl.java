package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.request.AdminAccountQuery;
import com.tickeasy.identity.model.dto.request.ChangeAccountStatusRequest;
import com.tickeasy.identity.model.dto.response.AdminAccountDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminAccountListResponse;
import com.tickeasy.identity.model.dto.response.AdminAccountMembershipResponse;
import com.tickeasy.identity.model.dto.response.AdminAccountSummaryResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.AdminAuditLog;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountSignInMethod;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.AdminAuditAction;
import com.tickeasy.identity.model.enums.AdminAuditTargetType;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.repository.AdminAccountMembershipRepository;
import com.tickeasy.identity.repository.AdminAccountRepository;
import com.tickeasy.identity.repository.AdminAuditLogRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.AccountStatusEventFactory;
import com.tickeasy.identity.service.AdminAccountService;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.PlatformStaffService;
import com.tickeasy.identity.service.RefreshTokenService;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

/**
 * Locking follows account-authorization-business.md 2.3: the account cannot sign in, its sessions
 * are revoked and its membership rights stop, because organization authorization requires an ACTIVE
 * account. Purchased tickets are untouched.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AdminAccountServiceImpl implements AdminAccountService {

  /** Read by the API Gateway: while present, every request of the account is answered 401. */
  public static final String LOCKED_ACCOUNT_KEY_PREFIX = "identity:auth:locked:";

  private static final char LIKE_ESCAPE = '!';
  private static final List<AccountStatus> LISTED_STATUSES =
      List.of(AccountStatus.ACTIVE, AccountStatus.INACTIVE, AccountStatus.LOCKED);
  private static final List<AdminAuditAction> STATUS_ACTIONS =
      List.of(AdminAuditAction.ACCOUNT_LOCKED, AdminAuditAction.ACCOUNT_UNLOCKED);

  private final PlatformStaffService platformStaffService;
  private final AdminAccountRepository accountRepository;
  private final AdminAccountMembershipRepository membershipRepository;
  private final AdminAuditLogRepository auditLogRepository;
  private final AdminAuditLogService auditLogService;
  private final OrganizationRepository organizationRepository;
  private final RoleRepository roleRepository;
  private final RefreshTokenService refreshTokenService;
  private final RedisService redisService;
  private final JwtTokenProvider jwtTokenProvider;
  private final OutboxWriter outboxWriter;
  private final AccountStatusEventFactory eventFactory;

  @Override
  @Transactional(readOnly = true)
  public AdminAccountListResponse listAccounts(
      UUID staffAccountId, AdminAccountQuery query, PageRequest pageRequest) {
    platformStaffService.requireActiveStaff(staffAccountId);
    AccountStatus status = query.status() == null ? null : AccountStatus.valueOf(query.status());

    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(), pageRequest.getSize(), sortOf(query.sort()));
    Page<Account> page = accountRepository.findAll(matching(status, query.q()), pageable);

    Map<AccountStatus, Long> counts = new EnumMap<>(AccountStatus.class);
    for (AccountStatus listed : LISTED_STATUSES) {
      counts.put(listed, accountRepository.count(matching(listed, query.q())));
    }

    List<AdminAccountSummaryResponse> content = toSummaries(page.getContent());
    return new AdminAccountListResponse(
        content,
        pageRequest.getPage(),
        pageRequest.getSize(),
        page.getTotalElements(),
        page.getTotalPages(),
        counts);
  }

  @Override
  @Transactional(readOnly = true)
  public AdminAccountDetailResponse getAccount(UUID staffAccountId, UUID accountId) {
    platformStaffService.requireActiveStaff(staffAccountId);
    return toDetail(findVisibleAccount(accountId));
  }

  @Override
  @Transactional
  public AdminAccountDetailResponse lockAccount(
      UUID staffAccountId, UUID accountId, ChangeAccountStatusRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    if (staffAccountId.equals(accountId)) {
      throw new BusinessException(ErrorCode.ADMIN_ACCOUNT_SELF_LOCK_FORBIDDEN);
    }
    Account account = lockVisibleAccount(accountId);
    if (!accountRepository.findPlatformStaffAccountIds(List.of(accountId)).isEmpty()) {
      throw new BusinessException(ErrorCode.ADMIN_ACCOUNT_PLATFORM_STAFF_PROTECTED);
    }
    if (account.getStatus() == AccountStatus.LOCKED) {
      throw new BusinessException(ErrorCode.ADMIN_ACCOUNT_ALREADY_LOCKED);
    }
    if (account.getStatus() != AccountStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ADMIN_ACCOUNT_STATUS_NOT_LOCKABLE);
    }

    String reason = request.reason().trim();
    Instant lockedAt = Instant.now();
    AccountStatus previousStatus = account.getStatus();
    account.setStatus(AccountStatus.LOCKED);
    accountRepository.saveAndFlush(account);
    auditLogService.record(
        staffAccountId,
        AdminAuditAction.ACCOUNT_LOCKED,
        AdminAuditTargetType.ACCOUNT,
        accountId.toString(),
        reason,
        Map.of("previousStatus", previousStatus.name()));
    outboxWriter.write(eventFactory.accountLocked(account, staffAccountId, reason, lockedAt));
    revokeSessions(accountId);

    log.info("Account {} locked by platform staff {}", accountId, staffAccountId);
    return toDetail(account);
  }

  @Override
  @Transactional
  public AdminAccountDetailResponse unlockAccount(
      UUID staffAccountId, UUID accountId, ChangeAccountStatusRequest request) {
    platformStaffService.requireActiveStaff(staffAccountId);
    Account account = lockVisibleAccount(accountId);
    if (account.getStatus() != AccountStatus.LOCKED) {
      throw new BusinessException(ErrorCode.ADMIN_ACCOUNT_NOT_LOCKED);
    }

    String reason = request.reason().trim();
    Instant unlockedAt = Instant.now();
    account.setStatus(AccountStatus.ACTIVE);
    accountRepository.saveAndFlush(account);
    auditLogService.record(
        staffAccountId,
        AdminAuditAction.ACCOUNT_UNLOCKED,
        AdminAuditTargetType.ACCOUNT,
        accountId.toString(),
        reason,
        Map.of("previousStatus", AccountStatus.LOCKED.name()));
    outboxWriter.write(eventFactory.accountUnlocked(account, staffAccountId, reason, unlockedAt));
    redisService.delete(LOCKED_ACCOUNT_KEY_PREFIX + accountId);

    log.info("Account {} unlocked by platform staff {}", accountId, staffAccountId);
    return toDetail(account);
  }

  /**
   * Revokes refresh tokens and marks the account as locked for the Gateway. The marker lives as
   * long as an access token issued before the lock, which is the longest any such token stays
   * valid; a rolled-back lock therefore leaves at most one short block.
   */
  private void revokeSessions(UUID accountId) {
    refreshTokenService.revokeAll(accountId);
    long ttlSeconds = jwtTokenProvider.getJwtExpirationMs() / 1000 + 60;
    redisService.setWithTTL(
        LOCKED_ACCOUNT_KEY_PREFIX + accountId, "1", ttlSeconds, TimeUnit.SECONDS);
  }

  private Account findVisibleAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .filter(account -> account.getStatus() != AccountStatus.DELETED)
        .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ACCOUNT_NOT_FOUND));
  }

  private Account lockVisibleAccount(UUID accountId) {
    return accountRepository
        .findByIdForUpdate(accountId)
        .filter(account -> account.getStatus() != AccountStatus.DELETED)
        .orElseThrow(() -> new BusinessException(ErrorCode.ADMIN_ACCOUNT_NOT_FOUND));
  }

  private Sort sortOf(String sort) {
    String value = sort == null ? "-createdAt" : sort;
    Sort.Direction direction = value.startsWith("-") ? Sort.Direction.DESC : Sort.Direction.ASC;
    String key = value.startsWith("-") ? value.substring(1) : value;
    if ("name".equals(key)) {
      return Sort.by(direction, "displayName", "fullName", "email");
    }
    return Sort.by(direction, "createdAt").and(Sort.by(Sort.Direction.ASC, "id"));
  }

  private Specification<Account> matching(AccountStatus status, String q) {
    return (root, criteriaQuery, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      predicates.add(builder.notEqual(root.get("status"), AccountStatus.DELETED));
      if (status != null) {
        predicates.add(builder.equal(root.get("status"), status));
      }
      if (StringUtils.hasText(q)) {
        String pattern = "%" + escapeLike(q.trim().toLowerCase(Locale.ROOT)) + "%";
        Predicate byEmail = builder.like(builder.lower(root.get("email")), pattern, LIKE_ESCAPE);
        Predicate byDisplayName =
            builder.like(builder.lower(root.get("displayName")), pattern, LIKE_ESCAPE);
        Predicate byFullName =
            builder.like(builder.lower(root.get("fullName")), pattern, LIKE_ESCAPE);
        predicates.add(builder.or(byEmail, byDisplayName, byFullName));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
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

  private List<AdminAccountSummaryResponse> toSummaries(List<Account> accounts) {
    Set<UUID> accountIds = new HashSet<>();
    for (Account account : accounts) {
      accountIds.add(account.getId());
    }
    if (accountIds.isEmpty()) {
      return List.of();
    }

    Set<UUID> staffIds = new HashSet<>(accountRepository.findPlatformStaffAccountIds(accountIds));
    Map<UUID, OrganizationMembership> membershipsByAccount = new HashMap<>();
    Set<UUID> organizationIds = new HashSet<>();
    Set<UUID> roleIds = new HashSet<>();
    for (OrganizationMembership membership :
        membershipRepository.findByAccountIds(accountIds, MembershipStatus.ACTIVE)) {
      membershipsByAccount.put(membership.getAccountId(), membership);
      organizationIds.add(membership.getOrgId());
      roleIds.add(membership.getRoleId());
    }
    Map<UUID, Organization> organizationsById = new HashMap<>();
    for (Organization organization : organizationRepository.findAllById(organizationIds)) {
      organizationsById.put(organization.getId(), organization);
    }
    Map<UUID, Role> rolesById = new HashMap<>();
    for (Role role : roleRepository.findAllById(roleIds)) {
      rolesById.put(role.getId(), role);
    }

    List<AdminAccountSummaryResponse> summaries = new ArrayList<>();
    for (Account account : accounts) {
      OrganizationMembership membership = membershipsByAccount.get(account.getId());
      AdminAccountMembershipResponse membershipResponse = null;
      if (membership != null) {
        Organization organization = organizationsById.get(membership.getOrgId());
        Role role = rolesById.get(membership.getRoleId());
        membershipResponse = toMembership(account, membership, organization, role);
      }
      summaries.add(
          new AdminAccountSummaryResponse(
              account.getId(),
              account.getEmail(),
              account.getDisplayName(),
              account.getFullName(),
              signInMethodsOf(account),
              membershipResponse,
              staffIds.contains(account.getId()),
              account.getStatus(),
              account.getCreatedAt()));
    }
    return summaries;
  }

  private AdminAccountMembershipResponse toMembership(
      Account account, OrganizationMembership membership, Organization organization, Role role) {
    String organizationName = null;
    if (organization != null) {
      organizationName =
          StringUtils.hasText(organization.getDisplayName())
              ? organization.getDisplayName()
              : organization.getLegalName();
    }
    return new AdminAccountMembershipResponse(
        membership.getOrgId(),
        organizationName,
        organization == null ? null : organization.getStatus(),
        role == null ? null : role.getCode(),
        membership.isRepresentative(),
        membership.getJoinedAt(),
        account.getStatus() == AccountStatus.ACTIVE);
  }

  private List<AccountSignInMethod> signInMethodsOf(Account account) {
    List<AccountSignInMethod> methods = new ArrayList<>();
    if (StringUtils.hasText(account.getPasswordHash())) {
      methods.add(AccountSignInMethod.PASSWORD);
    }
    if (StringUtils.hasText(account.getGoogleId())) {
      methods.add(AccountSignInMethod.GOOGLE);
    }
    return methods;
  }

  private AdminAccountDetailResponse toDetail(Account account) {
    AdminAccountSummaryResponse summary = toSummaries(List.of(account)).get(0);
    return new AdminAccountDetailResponse(
        summary.id(),
        summary.email(),
        summary.displayName(),
        summary.fullName(),
        account.getPhone(),
        summary.signInMethods(),
        summary.membership(),
        summary.platformAdmin(),
        summary.status(),
        summary.createdAt(),
        account.getTermsAcceptedAt(),
        null,
        null,
        loadStatusHistory(account.getId()));
  }

  private List<AdminAccountDetailResponse.StatusChange> loadStatusHistory(UUID accountId) {
    Specification<AdminAuditLog> statusChanges =
        (root, criteriaQuery, builder) ->
            builder.and(
                builder.equal(root.get("targetType"), AdminAuditTargetType.ACCOUNT),
                builder.equal(root.get("targetId"), accountId.toString()),
                root.get("action").in(STATUS_ACTIONS));
    Sort newestFirst = Sort.by(Sort.Order.desc("occurredAt"), Sort.Order.desc("id"));
    List<AdminAuditLog> entries = auditLogRepository.findAll(statusChanges, newestFirst);

    Set<UUID> actorIds = new HashSet<>();
    for (AdminAuditLog entry : entries) {
      if (entry.getActorAccountId() != null) {
        actorIds.add(entry.getActorAccountId());
      }
    }
    Map<UUID, String> actorNames = new HashMap<>();
    for (Account actor : accountRepository.findAllById(actorIds)) {
      actorNames.put(actor.getId(), displayNameOf(actor));
    }

    List<AdminAccountDetailResponse.StatusChange> history = new ArrayList<>();
    for (AdminAuditLog entry : entries) {
      AdminAccountDetailResponse.Actor actor = null;
      if (entry.getActorAccountId() != null) {
        String name = actorNames.get(entry.getActorAccountId());
        actor = new AdminAccountDetailResponse.Actor(entry.getActorAccountId(), name);
      }
      String action = entry.getAction() == AdminAuditAction.ACCOUNT_LOCKED ? "LOCK" : "UNLOCK";
      history.add(
          new AdminAccountDetailResponse.StatusChange(
              entry.getId(), action, entry.getNote(), entry.getOccurredAt(), actor));
    }
    return history;
  }

  private String displayNameOf(Account account) {
    if (StringUtils.hasText(account.getDisplayName())) {
      return account.getDisplayName();
    }
    if (StringUtils.hasText(account.getFullName())) {
      return account.getFullName();
    }
    return account.getEmail();
  }
}
