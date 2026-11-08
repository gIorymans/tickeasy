package com.tickeasy.identity.service.impl;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.dto.request.RevokeOrganizationInvitationsRequest;
import com.tickeasy.identity.model.dto.response.InvitationAcceptanceResponse;
import com.tickeasy.identity.model.dto.response.InvitationDetailResponse;
import com.tickeasy.identity.model.dto.response.OrganizationInvitationResponse;
import com.tickeasy.identity.model.dto.response.RevokeOrganizationInvitationsResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationInvitation;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.VerificationStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationInvitationRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.HashUtils;
import com.tickeasy.identity.service.OrganizationInvitationService;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationInvitationServiceImpl implements OrganizationInvitationService {

  private static final String ORG_MANAGER = "ORG_MANAGER";
  private static final String EVENT_TYPE_INVITATION_SENT = "ORGANIZATION_INVITATION_SENT";
  private static final String PENDING_EMAIL_CONSTRAINT =
      "ux_organization_invitations_pending_email";
  private static final String ACTIVE_MEMBERSHIP_CONSTRAINT = "ux_memberships_account_active";
  private static final int TOKEN_BYTES = 32;
  private static final List<VerificationStatus> IN_PROGRESS_APPLICATION_STATUSES =
      List.of(
          VerificationStatus.DRAFT,
          VerificationStatus.PENDING,
          VerificationStatus.REVIEWING,
          VerificationStatus.NEED_INFO);

  private final OrganizationInvitationRepository invitationRepository;
  private final OrganizationMembershipRepository membershipRepository;
  private final OrganizationRepository organizationRepository;
  private final RoleRepository roleRepository;
  private final AccountRepository accountRepository;
  private final PlatformStaffRoleRepository platformStaffRoleRepository;
  private final OutboxWriter outboxWriter;

  private final SecureRandom secureRandom = new SecureRandom();

  /**
   * Default of the {@code invitation_expiry_days} system parameter (account-authorization-business
   * .md 7.2). Admins set it in system settings; replace this with that value once the system
   * parameters API exposes it, instead of an environment variable.
   */
  private final Duration invitationTtl = Duration.ofDays(7);

  @Value("${tickeasy.invitation.web-base-url:http://localhost:3000}")
  private String webBaseUrl = "http://localhost:3000";

  @Override
  @Transactional(readOnly = true)
  public PageResponse<OrganizationInvitationResponse> listInvitations(
      UUID accountId, OrganizationInvitationStatus status, PageRequest pageRequest) {
    OrganizationMembership caller = getManagerMembership(accountId);
    UUID orgId = caller.getOrgId();
    Instant now = Instant.now();
    Pageable pageable =
        org.springframework.data.domain.PageRequest.of(
            pageRequest.getPage(),
            pageRequest.getSize(),
            Sort.by(Sort.Direction.DESC, "createdAt"));

    Page<OrganizationInvitation> page;
    if (status == null) {
      page = invitationRepository.findByOrgId(orgId, pageable);
    } else if (status == OrganizationInvitationStatus.PENDING) {
      page = invitationRepository.findOpenByOrgId(orgId, now, pageable);
    } else if (status == OrganizationInvitationStatus.EXPIRED) {
      page = invitationRepository.findExpiredByOrgId(orgId, now, pageable);
    } else {
      page = invitationRepository.findByOrgIdAndStatus(orgId, status, pageable);
    }

    List<OrganizationInvitationResponse> content = toResponses(page.getContent(), now);
    return PageResponse.of(
        content, pageRequest.getPage(), pageRequest.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional
  public OrganizationInvitationResponse createInvitation(
      UUID accountId, CreateOrganizationInvitationRequest request) {
    OrganizationMembership caller = getManagerMembership(accountId);
    Organization organization = getOrganization(caller.getOrgId());
    Role role = getOrganizationRole(request.roleCode());
    String email = normalizeEmail(request.email());
    Instant now = Instant.now();

    Optional<Account> invitee = accountRepository.findByEmailIgnoreCase(email);
    if (invitee.isPresent()) {
      assertAccountCanJoin(invitee.get());
    }
    releaseExpiredPendingSlot(organization.getId(), email, now);

    String token = generateToken();
    OrganizationInvitation invitation =
        OrganizationInvitation.builder()
            .orgId(organization.getId())
            .email(email)
            .roleId(role.getId())
            .tokenHash(HashUtils.sha256(token))
            .status(OrganizationInvitationStatus.PENDING)
            .invitedBy(accountId)
            .expiresAt(now.plus(invitationTtl))
            .lastSentAt(now)
            .sendCount(1)
            .build();
    savePendingInvitation(invitation);

    Account inviter = getAccount(accountId);
    queueInvitationEmail(invitation, organization, role, inviter, token);
    log.info("Invitation {} created for organization {}", invitation.getId(), organization.getId());
    return toResponse(invitation, role, inviter, now);
  }

  @Override
  @Transactional
  public OrganizationInvitationResponse resendInvitation(UUID accountId, UUID invitationId) {
    OrganizationMembership caller = getManagerMembership(accountId);
    OrganizationInvitation invitation = lockOrganizationInvitation(caller.getOrgId(), invitationId);
    Instant now = Instant.now();

    OrganizationInvitationStatus status = invitation.effectiveStatus(now);
    if (status == OrganizationInvitationStatus.PENDING) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_NOT_EXPIRED);
    }
    if (status == OrganizationInvitationStatus.REVOKED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_REVOKED);
    }
    if (status != OrganizationInvitationStatus.EXPIRED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ALREADY_RESPONDED);
    }

    Optional<Account> invitee = accountRepository.findByEmailIgnoreCase(invitation.getEmail());
    if (invitee.isPresent()) {
      assertAccountCanJoin(invitee.get());
    }
    // A row already persisted as EXPIRED may have been superseded by a newer invitation.
    if (invitation.getStatus() == OrganizationInvitationStatus.EXPIRED) {
      releaseExpiredPendingSlot(invitation.getOrgId(), invitation.getEmail(), now);
    }

    String token = generateToken();
    invitation.setTokenHash(HashUtils.sha256(token));
    invitation.setStatus(OrganizationInvitationStatus.PENDING);
    invitation.setExpiresAt(now.plus(invitationTtl));
    invitation.setLastSentAt(now);
    invitation.setSendCount(invitation.getSendCount() + 1);
    savePendingInvitation(invitation);

    Organization organization = getOrganization(invitation.getOrgId());
    Role role = getRole(invitation.getRoleId());
    Account inviter = getAccount(invitation.getInvitedBy());
    queueInvitationEmail(invitation, organization, role, inviter, token);
    log.info("Invitation {} resent by account {}", invitation.getId(), accountId);
    return toResponse(invitation, role, inviter, now);
  }

  @Override
  @Transactional
  public OrganizationInvitationResponse revokeInvitation(UUID accountId, UUID invitationId) {
    OrganizationMembership caller = getManagerMembership(accountId);
    OrganizationInvitation invitation = lockOrganizationInvitation(caller.getOrgId(), invitationId);
    Instant now = Instant.now();

    revoke(invitation, accountId, now);
    invitationRepository.save(invitation);

    log.info("Invitation {} revoked by account {}", invitation.getId(), accountId);
    Role role = getRole(invitation.getRoleId());
    Account inviter = getAccount(invitation.getInvitedBy());
    return toResponse(invitation, role, inviter, now);
  }

  @Override
  @Transactional
  public RevokeOrganizationInvitationsResponse revokeInvitations(
      UUID accountId, RevokeOrganizationInvitationsRequest request) {
    OrganizationMembership caller = getManagerMembership(accountId);
    Set<UUID> requestedIds = new LinkedHashSet<>(request.invitationIds());
    List<OrganizationInvitation> invitations =
        invitationRepository.findAllByOrgIdAndIdInForUpdate(caller.getOrgId(), requestedIds);
    // All-or-nothing: one unknown or foreign id aborts the whole revocation.
    if (invitations.size() != requestedIds.size()) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_NOT_FOUND);
    }

    Instant now = Instant.now();
    for (OrganizationInvitation invitation : invitations) {
      revoke(invitation, accountId, now);
    }
    invitationRepository.saveAll(invitations);

    log.info(
        "{} invitations revoked in organization {} by account {}",
        invitations.size(),
        caller.getOrgId(),
        accountId);
    return new RevokeOrganizationInvitationsResponse(
        invitations.size(), new ArrayList<>(requestedIds));
  }

  @Override
  @Transactional(readOnly = true)
  public InvitationDetailResponse getInvitation(String invitationToken) {
    OrganizationInvitation invitation =
        invitationRepository
            .findByTokenHash(hashToken(invitationToken))
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_INVITATION_NOT_FOUND));
    return toDetailResponse(invitation, Instant.now());
  }

  @Override
  @Transactional
  public InvitationAcceptanceResponse acceptInvitation(UUID accountId, String invitationToken) {
    OrganizationInvitation invitation = lockInvitationByToken(invitationToken);
    Instant now = Instant.now();
    assertRespondable(invitation, now);

    // Locking the account serializes concurrent acceptances of different invitations.
    Account account =
        accountRepository
            .findByIdForUpdate(accountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHORIZED));
    assertInvitedAccount(invitation, account);
    assertAccountCanJoin(account);

    Organization organization = getOrganization(invitation.getOrgId());
    boolean closedOrganization =
        organization.getStatus() == OrganizationStatus.CLOSED
            || organization.getStatus() == OrganizationStatus.INACTIVE;
    if (closedOrganization) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ORGANIZATION_UNAVAILABLE);
    }

    OrganizationMembership membership = joinOrganization(invitation, accountId, now);
    invitation.setStatus(OrganizationInvitationStatus.ACCEPTED);
    invitation.setRespondedAt(now);
    invitationRepository.save(invitation);

    Role role = getRole(invitation.getRoleId());
    log.info(
        "Invitation {} accepted; membership {} joined organization {}",
        invitation.getId(),
        membership.getId(),
        organization.getId());
    return new InvitationAcceptanceResponse(
        invitation.getId(),
        invitation.getStatus(),
        organization.getId(),
        organization.getDisplayName(),
        membership.getId(),
        role.getCode(),
        membership.getJoinedAt());
  }

  @Override
  @Transactional
  public InvitationDetailResponse rejectInvitation(UUID accountId, String invitationToken) {
    OrganizationInvitation invitation = lockInvitationByToken(invitationToken);
    Instant now = Instant.now();
    assertRespondable(invitation, now);

    Account account = getAccount(accountId);
    assertInvitedAccount(invitation, account);

    invitation.setStatus(OrganizationInvitationStatus.REJECTED);
    invitation.setRespondedAt(now);
    invitationRepository.save(invitation);

    log.info("Invitation {} rejected", invitation.getId());
    return toDetailResponse(invitation, now);
  }

  private OrganizationMembership getManagerMembership(UUID accountId) {
    OrganizationMembership membership =
        membershipRepository
            .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));
    Role role = getRole(membership.getRoleId());
    if (!ORG_MANAGER.equals(role.getCode())) {
      throw new ForbiddenException("Only ORG_MANAGER can manage organization invitations");
    }
    return membership;
  }

  /** Invitations of other organizations are reported as not found. */
  private OrganizationInvitation lockOrganizationInvitation(UUID orgId, UUID invitationId) {
    return invitationRepository
        .findByIdAndOrgIdForUpdate(invitationId, orgId)
        .orElseThrow(() -> new BusinessException(ErrorCode.ORG_INVITATION_NOT_FOUND));
  }

  private OrganizationInvitation lockInvitationByToken(String invitationToken) {
    return invitationRepository
        .findByTokenHashForUpdate(hashToken(invitationToken))
        .orElseThrow(() -> new BusinessException(ErrorCode.ORG_INVITATION_NOT_FOUND));
  }

  /** Eligibility rules of account-authorization-business.md 4.1, 4.3 and 5.1. */
  private void assertAccountCanJoin(Account account) {
    if (account.getStatus() == AccountStatus.LOCKED
        || account.getStatus() == AccountStatus.DELETED
        || account.getDeletedAt() != null) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ACCOUNT_UNAVAILABLE);
    }
    if (!platformStaffRoleRepository.findByIdAccountId(account.getId()).isEmpty()) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN);
    }
    if (membershipRepository.existsByAccountIdAndStatus(account.getId(), MembershipStatus.ACTIVE)) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ACCOUNT_IN_ORGANIZATION);
    }
    if (organizationRepository.existsByOwnerAccountIdAndVerificationStatusIn(
        account.getId(), IN_PROGRESS_APPLICATION_STATUSES)) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ACCOUNT_HAS_APPLICATION);
    }
  }

  private void assertRespondable(OrganizationInvitation invitation, Instant now) {
    OrganizationInvitationStatus status = invitation.effectiveStatus(now);
    if (status == OrganizationInvitationStatus.REVOKED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_REVOKED);
    }
    if (status == OrganizationInvitationStatus.EXPIRED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_EXPIRED);
    }
    if (status != OrganizationInvitationStatus.PENDING) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ALREADY_RESPONDED);
    }
  }

  private void assertInvitedAccount(OrganizationInvitation invitation, Account account) {
    if (!invitation.getEmail().equalsIgnoreCase(account.getEmail())) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_EMAIL_MISMATCH);
    }
  }

  /** Open and expired invitations can be revoked; answered or revoked ones cannot. */
  private void revoke(OrganizationInvitation invitation, UUID accountId, Instant now) {
    OrganizationInvitationStatus status = invitation.getStatus();
    if (status == OrganizationInvitationStatus.REVOKED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_REVOKED);
    }
    if (status == OrganizationInvitationStatus.ACCEPTED
        || status == OrganizationInvitationStatus.REJECTED) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ALREADY_RESPONDED);
    }
    invitation.setStatus(OrganizationInvitationStatus.REVOKED);
    invitation.setRevokedBy(accountId);
    invitation.setRevokedAt(now);
  }

  /**
   * Frees the single open slot per organization and email: an open invitation blocks a new one, an
   * expired one is persisted as EXPIRED so the partial unique index accepts the new row.
   */
  private void releaseExpiredPendingSlot(UUID orgId, String email, Instant now) {
    Optional<OrganizationInvitation> existing =
        invitationRepository.findByOrgIdAndEmailAndStatusForUpdate(
            orgId, email, OrganizationInvitationStatus.PENDING);
    if (existing.isEmpty()) {
      return;
    }
    OrganizationInvitation pending = existing.get();
    if (pending.getExpiresAt().isAfter(now)) {
      throw new BusinessException(ErrorCode.ORG_INVITATION_ALREADY_PENDING);
    }
    pending.setStatus(OrganizationInvitationStatus.EXPIRED);
    invitationRepository.saveAndFlush(pending);
  }

  private void savePendingInvitation(OrganizationInvitation invitation) {
    try {
      invitationRepository.saveAndFlush(invitation);
    } catch (DataIntegrityViolationException ex) {
      if (hasConstraint(ex, PENDING_EMAIL_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.ORG_INVITATION_ALREADY_PENDING);
      }
      throw ex;
    }
  }

  /** Reuses a previous membership row because (org_id, account_id) is unique. */
  private OrganizationMembership joinOrganization(
      OrganizationInvitation invitation, UUID accountId, Instant now) {
    OrganizationMembership membership =
        membershipRepository
            .findByOrgIdAndAccountId(invitation.getOrgId(), accountId)
            .orElseGet(OrganizationMembership::new);
    membership.setOrgId(invitation.getOrgId());
    membership.setAccountId(accountId);
    membership.setRoleId(invitation.getRoleId());
    membership.setRepresentative(false);
    membership.setStatus(MembershipStatus.ACTIVE);
    membership.setJoinedAt(now);
    membership.setLeftAt(null);
    try {
      return membershipRepository.saveAndFlush(membership);
    } catch (DataIntegrityViolationException ex) {
      if (hasConstraint(ex, ACTIVE_MEMBERSHIP_CONSTRAINT)) {
        throw new BusinessException(ErrorCode.ORG_INVITATION_ACCOUNT_IN_ORGANIZATION);
      }
      throw ex;
    }
  }

  private void queueInvitationEmail(
      OrganizationInvitation invitation,
      Organization organization,
      Role role,
      Account inviter,
      String token) {
    Optional<Account> recipient = accountRepository.findByEmailIgnoreCase(invitation.getEmail());
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("invitationId", invitation.getId().toString());
    payload.put("email", invitation.getEmail());
    payload.put("organizationId", organization.getId().toString());
    payload.put("organizationName", organization.getDisplayName());
    payload.put("roleCode", role.getCode());
    payload.put("inviterName", displayName(inviter));
    payload.put("invitationUrl", stripTrailingSlash(webBaseUrl) + "/invitations/" + token);
    payload.put("expiresAt", invitation.getExpiresAt().toString());
    // Null for invitees without an account yet; lets Notification add a web notification.
    String recipientAccountId = recipient.map(account -> account.getId().toString()).orElse(null);
    payload.put("recipientAccountId", recipientAccountId);

    outboxWriter.write(
        OutboxMessage.builder()
            .topic(KafkaTopics.ACCOUNT_TOPIC)
            .aggregateType("ORGANIZATION_INVITATION")
            .aggregateId(invitation.getId().toString())
            .eventType(EVENT_TYPE_INVITATION_SENT)
            .eventVersion(1)
            .payload(payload)
            .build());
  }

  private List<OrganizationInvitationResponse> toResponses(
      List<OrganizationInvitation> invitations, Instant now) {
    Set<UUID> inviterIds = new HashSet<>();
    Set<UUID> roleIds = new HashSet<>();
    for (OrganizationInvitation invitation : invitations) {
      inviterIds.add(invitation.getInvitedBy());
      roleIds.add(invitation.getRoleId());
    }
    Map<UUID, Account> invitersById = new HashMap<>();
    accountRepository.findAllById(inviterIds).forEach(a -> invitersById.put(a.getId(), a));
    Map<UUID, Role> rolesById = new HashMap<>();
    roleRepository.findAllById(roleIds).forEach(role -> rolesById.put(role.getId(), role));

    List<OrganizationInvitationResponse> responses = new ArrayList<>();
    for (OrganizationInvitation invitation : invitations) {
      Role role = rolesById.get(invitation.getRoleId());
      Account inviter = invitersById.get(invitation.getInvitedBy());
      responses.add(toResponse(invitation, role, inviter, now));
    }
    return responses;
  }

  private OrganizationInvitationResponse toResponse(
      OrganizationInvitation invitation, Role role, Account inviter, Instant now) {
    return new OrganizationInvitationResponse(
        invitation.getId(),
        invitation.getEmail(),
        role == null ? null : role.getCode(),
        invitation.effectiveStatus(now),
        invitation.getInvitedBy(),
        displayName(inviter),
        invitation.getExpiresAt(),
        invitation.getLastSentAt(),
        invitation.getSendCount(),
        invitation.getRespondedAt(),
        invitation.getRevokedAt(),
        invitation.getCreatedAt());
  }

  private InvitationDetailResponse toDetailResponse(
      OrganizationInvitation invitation, Instant now) {
    Organization organization = getOrganization(invitation.getOrgId());
    Role role = getRole(invitation.getRoleId());
    Account inviter = accountRepository.findById(invitation.getInvitedBy()).orElse(null);
    return new InvitationDetailResponse(
        invitation.getId(),
        organization.getId(),
        organization.getDisplayName(),
        invitation.getEmail(),
        role.getCode(),
        displayName(inviter),
        invitation.effectiveStatus(now),
        invitation.getExpiresAt(),
        invitation.getRespondedAt());
  }

  private Role getOrganizationRole(String roleCode) {
    Role role =
        roleRepository
            .findByCode(roleCode)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_ROLE_CODE_INVALID));
    if (role.getOrgId() != null || "PLATFORM_ADMIN".equals(role.getCode())) {
      throw new BusinessException(ErrorCode.ORG_ROLE_CODE_INVALID);
    }
    return role;
  }

  private Role getRole(UUID roleId) {
    return roleRepository
        .findById(roleId)
        .orElseThrow(() -> new ResourceNotFoundException("Role not found"));
  }

  private Organization getOrganization(UUID orgId) {
    return organizationRepository
        .findById(orgId)
        .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));
  }

  private Account getAccount(UUID accountId) {
    return accountRepository
        .findById(accountId)
        .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
  }

  private String displayName(Account account) {
    if (account == null) {
      return null;
    }
    if (StringUtils.hasText(account.getFullName())) {
      return account.getFullName();
    }
    if (StringUtils.hasText(account.getDisplayName())) {
      return account.getDisplayName();
    }
    return account.getEmail();
  }

  private String normalizeEmail(String email) {
    return email.trim().toLowerCase(Locale.ROOT);
  }

  private String generateToken() {
    byte[] bytes = new byte[TOKEN_BYTES];
    secureRandom.nextBytes(bytes);
    return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
  }

  private String hashToken(String invitationToken) {
    String token = invitationToken == null ? "" : invitationToken.trim();
    return HashUtils.sha256(token);
  }

  private String stripTrailingSlash(String url) {
    return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
  }

  private boolean hasConstraint(Throwable throwable, String constraintName) {
    Throwable current = throwable;
    while (current != null) {
      String message = current.getMessage();
      if (message != null && message.contains(constraintName)) {
        return true;
      }
      current = current.getCause();
    }
    return false;
  }
}
