package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationInvitation;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.enums.SystemParameterGroup;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.OrganizationInvitationRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.OrganizationInvitationServiceImpl;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class OrganizationInvitationExpiryTest {

  private static final UUID MANAGER_ID = UUID.randomUUID();
  private static final UUID ORG_ID = UUID.randomUUID();

  private final Role managerRole =
      Role.builder()
          .id(UUID.randomUUID())
          .code("ORG_MANAGER")
          .name("Manager")
          .scope(RoleScope.ORGANIZATION)
          .build();
  private final Role staffRole =
      Role.builder()
          .id(UUID.randomUUID())
          .code("CHECKIN_STAFF")
          .name("Check-in staff")
          .scope(RoleScope.ORGANIZATION)
          .build();

  private OrganizationInvitationRepository invitationRepository;
  private SystemParameterValuesReader valuesReader;
  private OrganizationInvitationService service;
  private OrganizationInvitation savedInvitation;

  @BeforeEach
  void setUp() {
    invitationRepository = mock(OrganizationInvitationRepository.class);
    OrganizationMembershipRepository membershipRepository =
        mock(OrganizationMembershipRepository.class);
    OrganizationRepository organizationRepository = mock(OrganizationRepository.class);
    RoleRepository roleRepository = mock(RoleRepository.class);
    AccountRepository accountRepository = mock(AccountRepository.class);
    valuesReader = mock(SystemParameterValuesReader.class);

    OrganizationMembership manager =
        OrganizationMembership.builder()
            .id(UUID.randomUUID())
            .orgId(ORG_ID)
            .accountId(MANAGER_ID)
            .roleId(managerRole.getId())
            .status(MembershipStatus.ACTIVE)
            .build();
    when(membershipRepository.findFirstByAccountIdAndStatus(MANAGER_ID, MembershipStatus.ACTIVE))
        .thenReturn(Optional.of(manager));

    lenient()
        .when(roleRepository.findById(managerRole.getId()))
        .thenReturn(Optional.of(managerRole));
    lenient().when(roleRepository.findById(staffRole.getId())).thenReturn(Optional.of(staffRole));
    lenient()
        .when(roleRepository.findByCode(staffRole.getCode()))
        .thenReturn(Optional.of(staffRole));

    Organization organization = Organization.builder().displayName("Org").build();
    organization.setId(ORG_ID);
    organization.setStatus(OrganizationStatus.ACTIVE);
    when(organizationRepository.findById(ORG_ID)).thenReturn(Optional.of(organization));

    Account inviter = Account.builder().email("manager@example.com").build();
    inviter.setId(MANAGER_ID);
    when(accountRepository.findById(MANAGER_ID)).thenReturn(Optional.of(inviter));

    lenient()
        .when(invitationRepository.findByOrgIdAndEmailAndStatusForUpdate(any(), anyString(), any()))
        .thenReturn(Optional.empty());

    service =
        new OrganizationInvitationServiceImpl(
            invitationRepository,
            membershipRepository,
            organizationRepository,
            roleRepository,
            accountRepository,
            mock(PlatformStaffRoleRepository.class),
            mock(OutboxWriter.class),
            valuesReader);
  }

  @Test
  @DisplayName("A new invitation expires after the current parameter, not a fixed week")
  void createInvitationUsesCurrentParameter() {
    givenExpiryDays(7);
    Instant beforeFirst = Instant.now();

    OrganizationInvitation first = createInvitation("first@example.com");

    assertThat(first.getExpiresAt())
        .isBetween(beforeFirst.plus(Duration.ofDays(7)), Instant.now().plus(Duration.ofDays(7)));

    givenExpiryDays(3);
    Instant beforeSecond = Instant.now();

    OrganizationInvitation second = createInvitation("second@example.com");

    assertThat(second.getExpiresAt())
        .isBetween(beforeSecond.plus(Duration.ofDays(3)), Instant.now().plus(Duration.ofDays(3)));
  }

  @Test
  @DisplayName("Resending an expired invitation restarts its expiry from now")
  void resendInvitationUsesCurrentParameter() {
    givenExpiryDays(3);
    OrganizationInvitation expired =
        OrganizationInvitation.builder()
            .orgId(ORG_ID)
            .email("invitee@example.com")
            .roleId(staffRole.getId())
            .tokenHash("old-hash")
            .status(OrganizationInvitationStatus.EXPIRED)
            .invitedBy(MANAGER_ID)
            .expiresAt(Instant.now().minus(Duration.ofDays(2)))
            .lastSentAt(Instant.now().minus(Duration.ofDays(9)))
            .sendCount(1)
            .build();
    expired.setId(UUID.randomUUID());
    when(invitationRepository.findByIdAndOrgIdForUpdate(expired.getId(), ORG_ID))
        .thenReturn(Optional.of(expired));

    Instant before = Instant.now();
    service.resendInvitation(MANAGER_ID, expired.getId());

    assertThat(expired.getStatus()).isEqualTo(OrganizationInvitationStatus.PENDING);
    assertThat(expired.getSendCount()).isEqualTo(2);
    assertThat(expired.getExpiresAt())
        .isBetween(before.plus(Duration.ofDays(3)), Instant.now().plus(Duration.ofDays(3)));
  }

  private OrganizationInvitation createInvitation(String email) {
    service.createInvitation(
        MANAGER_ID, new CreateOrganizationInvitationRequest(email, staffRole.getCode()));
    return savedInvitation;
  }

  private void givenExpiryDays(int days) {
    when(valuesReader.readInt(SystemParameterGroup.REVIEW, "invitationExpiryDays"))
        .thenReturn(days);
    savedInvitation = null;
    doAnswer(
            call -> {
              OrganizationInvitation invitation = call.getArgument(0);
              if (invitation.getId() == null) {
                invitation.setId(UUID.randomUUID());
              }
              savedInvitation = invitation;
              return invitation;
            })
        .when(invitationRepository)
        .saveAndFlush(any());
  }
}
