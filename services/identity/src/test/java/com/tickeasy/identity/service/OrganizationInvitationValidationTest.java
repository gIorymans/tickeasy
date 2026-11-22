package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.dto.response.InvitationAcceptanceResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationInvitation;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.AccountStatus;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationInvitationRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.OrganizationInvitationServiceImpl;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;

/**
 * Invitation rules of account-authorization-business.md 5.1: an invitation expires after 7 days,
 * can be revoked, and cannot make an account a member of two organizations.
 */
class OrganizationInvitationValidationTest {

  private static final String TOKEN = "invitation-token";
  private static final String INVITEE_EMAIL = "invitee@example.com";

  private final UUID orgId = UUID.randomUUID();
  private final Role checkinRole =
      Role.builder()
          .id(UUID.randomUUID())
          .code("CHECKIN_STAFF")
          .name("Check-in staff")
          .scope(RoleScope.ORGANIZATION)
          .build();
  private final Role managerRole =
      Role.builder()
          .id(UUID.randomUUID())
          .code("ORG_MANAGER")
          .name("Manager")
          .scope(RoleScope.ORGANIZATION)
          .build();

  private OrganizationInvitationRepository invitationRepository;
  private OrganizationMembershipRepository membershipRepository;
  private OrganizationRepository organizationRepository;
  private AccountRepository accountRepository;
  private PlatformStaffRoleRepository platformStaffRoleRepository;
  private OutboxWriter outboxWriter;
  private OrganizationInvitationService service;

  private Account invitee;

  @BeforeEach
  void setUp() {
    invitationRepository = mock(OrganizationInvitationRepository.class);
    membershipRepository = mock(OrganizationMembershipRepository.class);
    organizationRepository = mock(OrganizationRepository.class);
    accountRepository = mock(AccountRepository.class);
    platformStaffRoleRepository = mock(PlatformStaffRoleRepository.class);
    outboxWriter = mock(OutboxWriter.class);
    RoleRepository roleRepository = mock(RoleRepository.class);
    for (Role role : List.of(checkinRole, managerRole)) {
      lenient().when(roleRepository.findById(role.getId())).thenReturn(Optional.of(role));
      lenient().when(roleRepository.findByCode(role.getCode())).thenReturn(Optional.of(role));
    }
    service =
        new OrganizationInvitationServiceImpl(
            invitationRepository,
            membershipRepository,
            organizationRepository,
            roleRepository,
            accountRepository,
            platformStaffRoleRepository,
            outboxWriter);

    invitee = Account.builder().email(INVITEE_EMAIL).status(AccountStatus.ACTIVE).build();
    invitee.setId(UUID.randomUUID());
    lenient()
        .when(accountRepository.findByIdForUpdate(invitee.getId()))
        .thenReturn(Optional.of(invitee));
    lenient().when(accountRepository.findById(invitee.getId())).thenReturn(Optional.of(invitee));
    lenient()
        .when(accountRepository.findByEmailIgnoreCase(INVITEE_EMAIL))
        .thenReturn(Optional.of(invitee));
    lenient().when(platformStaffRoleRepository.findByIdAccountId(any())).thenReturn(List.of());

    Organization organization = Organization.builder().displayName("Org A").build();
    organization.setId(orgId);
    organization.setStatus(OrganizationStatus.ACTIVE);
    lenient().when(organizationRepository.findById(orgId)).thenReturn(Optional.of(organization));
  }

  @Nested
  class Expired {

    @Test
    void accept_pastExpiry_isRefusedAndJoinsNothing() {
      givenInvitation(OrganizationInvitationStatus.PENDING, Instant.now().minusSeconds(1));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_EXPIRED);
      verify(membershipRepository, never()).saveAndFlush(any());
    }

    /** Expiry is computed at read time, even before a job persists EXPIRED. */
    @Test
    void accept_exactlyAtExpiry_isRefused() {
      Instant now = Instant.now();
      givenInvitation(OrganizationInvitationStatus.PENDING, now);

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_EXPIRED);
    }

    @Test
    void reject_pastExpiry_isRefused() {
      givenInvitation(
          OrganizationInvitationStatus.EXPIRED, Instant.now().minus(Duration.ofDays(1)));

      assertRefused(
          () -> service.rejectInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_EXPIRED);
      verify(invitationRepository, never()).save(any());
    }

    @Test
    void resend_stillOpen_isRefused() {
      OrganizationInvitation open =
          givenInvitation(
              OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(3)));
      UUID managerId = givenManager();

      assertRefused(
          () -> service.resendInvitation(managerId, open.getId()),
          ErrorCode.ORG_INVITATION_NOT_EXPIRED);
    }

    @Test
    void create_whileAnOpenInvitationExists_isRefused() {
      UUID managerId = givenManager();
      OrganizationInvitation open =
          invitation(OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(2)));
      when(invitationRepository.findByOrgIdAndEmailAndStatusForUpdate(
              orgId, INVITEE_EMAIL, OrganizationInvitationStatus.PENDING))
          .thenReturn(Optional.of(open));
      when(membershipRepository.existsByAccountIdAndStatus(
              invitee.getId(), MembershipStatus.ACTIVE))
          .thenReturn(false);

      assertRefused(
          () ->
              service.createInvitation(
                  managerId,
                  new CreateOrganizationInvitationRequest(INVITEE_EMAIL, "CHECKIN_STAFF")),
          ErrorCode.ORG_INVITATION_ALREADY_PENDING);
      verify(outboxWriter, never()).write(any());
    }
  }

  @Nested
  class Revoked {

    @Test
    void accept_revoked_isRefusedEvenBeforeExpiry() {
      givenInvitation(OrganizationInvitationStatus.REVOKED, Instant.now().plus(Duration.ofDays(5)));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_REVOKED);
      verify(membershipRepository, never()).saveAndFlush(any());
    }

    /** Revocation wins over expiry: a revoked link must say so, not "expired". */
    @Test
    void accept_revokedAndExpired_reportsRevoked() {
      givenInvitation(
          OrganizationInvitationStatus.REVOKED, Instant.now().minus(Duration.ofDays(1)));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_REVOKED);
    }

    @Test
    void reject_revoked_isRefused() {
      givenInvitation(OrganizationInvitationStatus.REVOKED, Instant.now().plus(Duration.ofDays(5)));

      assertRefused(
          () -> service.rejectInvitation(invitee.getId(), TOKEN), ErrorCode.ORG_INVITATION_REVOKED);
    }

    @Test
    void resend_revoked_isRefused() {
      OrganizationInvitation revoked =
          givenInvitation(
              OrganizationInvitationStatus.REVOKED, Instant.now().minus(Duration.ofDays(1)));
      UUID managerId = givenManager();

      assertRefused(
          () -> service.resendInvitation(managerId, revoked.getId()),
          ErrorCode.ORG_INVITATION_REVOKED);
    }

    @Test
    void revoke_twice_isRefused() {
      OrganizationInvitation revoked =
          givenInvitation(
              OrganizationInvitationStatus.REVOKED, Instant.now().plus(Duration.ofDays(5)));
      UUID managerId = givenManager();

      assertRefused(
          () -> service.revokeInvitation(managerId, revoked.getId()),
          ErrorCode.ORG_INVITATION_REVOKED);
    }

    @Test
    void accept_alreadyAccepted_isRefused() {
      givenInvitation(
          OrganizationInvitationStatus.ACCEPTED, Instant.now().plus(Duration.ofDays(5)));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN),
          ErrorCode.ORG_INVITATION_ALREADY_RESPONDED);
    }
  }

  @Nested
  class InviteeInAnotherOrganization {

    @Test
    void accept_whileMemberElsewhere_isRefusedAndJoinsNothing() {
      givenInvitation(OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(5)));
      when(membershipRepository.existsByAccountIdAndStatus(
              invitee.getId(), MembershipStatus.ACTIVE))
          .thenReturn(true);

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN),
          ErrorCode.ORG_INVITATION_ACCOUNT_IN_ORGANIZATION);
      verify(membershipRepository, never()).saveAndFlush(any());
      verify(invitationRepository, never()).save(any());
    }

    @Test
    void create_forMemberOfAnotherOrganization_isRefusedWithoutEmail() {
      UUID managerId = givenManager();
      when(membershipRepository.existsByAccountIdAndStatus(
              invitee.getId(), MembershipStatus.ACTIVE))
          .thenReturn(true);

      assertRefused(
          () ->
              service.createInvitation(
                  managerId,
                  new CreateOrganizationInvitationRequest(INVITEE_EMAIL, "CHECKIN_STAFF")),
          ErrorCode.ORG_INVITATION_ACCOUNT_IN_ORGANIZATION);
      verify(invitationRepository, never()).saveAndFlush(any());
      verify(outboxWriter, never()).write(any());
    }

    /**
     * Two invitations accepted at the same moment: the check passes for both, and the partial
     * unique index on active memberships rejects the second insert.
     */
    @Test
    void accept_racingAnotherAcceptance_mapsTheUniqueIndexToAccountInOrganization() {
      givenInvitation(OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(5)));
      when(membershipRepository.existsByAccountIdAndStatus(
              invitee.getId(), MembershipStatus.ACTIVE))
          .thenReturn(false);
      when(membershipRepository.findByOrgIdAndAccountId(orgId, invitee.getId()))
          .thenReturn(Optional.empty());
      when(membershipRepository.saveAndFlush(any()))
          .thenThrow(
              new DataIntegrityViolationException(
                  "could not execute statement",
                  new ConstraintViolationException(
                      "could not execute statement",
                      // The message PostgreSQL returns, which the service matches on.
                      new SQLException(
                          "ERROR: duplicate key value violates unique constraint"
                              + " \"ux_memberships_account_active\"",
                          "23505"),
                      "ux_memberships_account_active")));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN),
          ErrorCode.ORG_INVITATION_ACCOUNT_IN_ORGANIZATION);
      verify(invitationRepository, never()).save(any());
    }

    @Test
    void accept_byPlatformStaff_isRefused() {
      givenInvitation(OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(5)));
      when(platformStaffRoleRepository.findByIdAccountId(invitee.getId()))
          .thenReturn(List.of(mock(com.tickeasy.identity.model.entity.PlatformStaffRole.class)));

      assertRefused(
          () -> service.acceptInvitation(invitee.getId(), TOKEN),
          ErrorCode.ORG_INVITATION_PLATFORM_STAFF_FORBIDDEN);
    }

    @Test
    void accept_byAnotherAccount_isRefused() {
      givenInvitation(OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(5)));
      Account stranger =
          Account.builder().email("stranger@example.com").status(AccountStatus.ACTIVE).build();
      stranger.setId(UUID.randomUUID());
      when(accountRepository.findByIdForUpdate(stranger.getId())).thenReturn(Optional.of(stranger));

      assertRefused(
          () -> service.acceptInvitation(stranger.getId(), TOKEN),
          ErrorCode.ORG_INVITATION_EMAIL_MISMATCH);
    }

    @Test
    void accept_openInvitationForFreeAccount_joinsWithInvitedRole() {
      OrganizationInvitation invitation =
          givenInvitation(
              OrganizationInvitationStatus.PENDING, Instant.now().plus(Duration.ofDays(5)));
      when(membershipRepository.existsByAccountIdAndStatus(
              invitee.getId(), MembershipStatus.ACTIVE))
          .thenReturn(false);
      when(membershipRepository.findByOrgIdAndAccountId(orgId, invitee.getId()))
          .thenReturn(Optional.empty());
      when(membershipRepository.saveAndFlush(any()))
          .thenAnswer(
              call -> {
                OrganizationMembership saved = call.getArgument(0);
                saved.setId(UUID.randomUUID());
                return saved;
              });

      InvitationAcceptanceResponse response = service.acceptInvitation(invitee.getId(), TOKEN);

      assertThat(invitation.getStatus()).isEqualTo(OrganizationInvitationStatus.ACCEPTED);
      assertThat(response.roleCode()).isEqualTo("CHECKIN_STAFF");
      verify(invitationRepository).save(invitation);
    }
  }

  private OrganizationInvitation givenInvitation(
      OrganizationInvitationStatus status, Instant expiresAt) {
    OrganizationInvitation invitation = invitation(status, expiresAt);
    lenient()
        .when(invitationRepository.findByTokenHashForUpdate(anyString()))
        .thenReturn(Optional.of(invitation));
    lenient()
        .when(invitationRepository.findByIdAndOrgIdForUpdate(invitation.getId(), orgId))
        .thenReturn(Optional.of(invitation));
    return invitation;
  }

  private OrganizationInvitation invitation(
      OrganizationInvitationStatus status, Instant expiresAt) {
    OrganizationInvitation invitation =
        OrganizationInvitation.builder()
            .orgId(orgId)
            .email(INVITEE_EMAIL)
            .roleId(checkinRole.getId())
            .tokenHash("hash")
            .status(status)
            .invitedBy(UUID.randomUUID())
            .expiresAt(expiresAt)
            .lastSentAt(Instant.now())
            .build();
    invitation.setId(UUID.randomUUID());
    return invitation;
  }

  /** An organization manager of {@link #orgId}, the caller of manager-only actions. */
  private UUID givenManager() {
    UUID managerId = UUID.randomUUID();
    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(orgId)
            .accountId(managerId)
            .roleId(managerRole.getId())
            .status(MembershipStatus.ACTIVE)
            .build();
    when(membershipRepository.findFirstByAccountIdAndStatus(managerId, MembershipStatus.ACTIVE))
        .thenReturn(Optional.of(membership));
    return managerId;
  }

  private static void assertRefused(Runnable call, ErrorCode expected) {
    assertThatThrownBy(call::run)
        .isInstanceOf(BusinessException.class)
        .extracting(error -> ((BusinessException) error).getErrorCode())
        .isEqualTo(expected);
  }
}
