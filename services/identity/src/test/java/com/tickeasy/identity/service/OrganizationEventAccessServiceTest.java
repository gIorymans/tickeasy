package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.identity.repository.OrganizationEventAccessRepository;
import com.tickeasy.identity.repository.OrganizationEventAccessRepository.ActiveMembership;
import com.tickeasy.identity.repository.OrganizationEventAccessRepository.ActiveOrganizationMembership;
import com.tickeasy.identity.repository.OrganizationEventAccessRepository.AssignedEventProjection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationEventAccessServiceTest {

  private OrganizationEventAccessRepository repository;
  private OrganizationEventAccessService service;

  @BeforeEach
  void setUp() {
    repository = mock(OrganizationEventAccessRepository.class);
    service = new OrganizationEventAccessService(repository);
  }

  @Test
  void listAccountCheckinAccessReturnsOrgWideForOrgManagerAndFiltersUnassignedStaff() {
    UUID accountId = UUID.randomUUID();
    UUID orgManagerOrgId = UUID.randomUUID();
    UUID staffOrgId = UUID.randomUUID();
    UUID emptyStaffOrgId = UUID.randomUUID();

    UUID orgManagerMembershipId = UUID.randomUUID();
    UUID staffMembershipId = UUID.randomUUID();
    UUID emptyStaffMembershipId = UUID.randomUUID();

    UUID assignedEventOne = UUID.randomUUID();
    UUID assignedEventTwo = UUID.randomUUID();

    when(repository.findActiveMembershipsByAccountId(accountId))
        .thenReturn(
            List.of(
                membershipProjection(orgManagerMembershipId, orgManagerOrgId, "ORG_MANAGER"),
                membershipProjection(staffMembershipId, staffOrgId, "CHECKIN_STAFF"),
                membershipProjection(emptyStaffMembershipId, emptyStaffOrgId, "EVENT_MANAGER")));
    when(repository.findAssignedEventIdsByMembershipIds(
            List.of(staffMembershipId, emptyStaffMembershipId)))
        .thenReturn(
            List.of(
                assignedEventProjection(staffMembershipId, assignedEventOne),
                assignedEventProjection(staffMembershipId, assignedEventTwo)));

    List<OrganizationEventAccessService.CheckinAccess> accesses =
        service.listAccountCheckinAccess(accountId);

    assertThat(accesses)
        .containsExactly(
            new OrganizationEventAccessService.CheckinAccess(
                orgManagerOrgId, "ORG_MANAGER", true, List.of()),
            new OrganizationEventAccessService.CheckinAccess(
                staffOrgId, "CHECKIN_STAFF", false, List.of(assignedEventOne, assignedEventTwo)));
  }

  @Test
  void listAccountCheckinAccessReturnsEmptyWhenAccountOrOrgInactive() {
    UUID accountId = UUID.randomUUID();
    when(repository.findActiveMembershipsByAccountId(accountId)).thenReturn(List.of());

    List<OrganizationEventAccessService.CheckinAccess> accesses =
        service.listAccountCheckinAccess(accountId);

    assertThat(accesses).isEmpty();
    verify(repository, never()).findAssignedEventIdsByMembershipIds(any());
  }

  @Test
  void checkEventCheckinPermissionAllowsOrgManagerForAnyOrganizationEvent() {
    UUID accountId = UUID.randomUUID();
    UUID organizationId = UUID.randomUUID();
    UUID eventId = UUID.randomUUID();
    UUID membershipId = UUID.randomUUID();

    when(repository.findActiveMembership(organizationId, accountId))
        .thenReturn(Optional.of(activeMembership(membershipId, "ORG_MANAGER")));

    OrganizationEventAccessService.CheckinPermission permission =
        service.checkEventCheckinPermission(accountId, eventId, organizationId);

    assertThat(permission)
        .isEqualTo(new OrganizationEventAccessService.CheckinPermission(true, "ORG_MANAGER"));
    verify(repository, never()).existsAssignedEvent(any(), any());
  }

  @Test
  void checkEventCheckinPermissionValidatesExplicitAssignmentForStaff() {
    UUID accountId = UUID.randomUUID();
    UUID organizationId = UUID.randomUUID();
    UUID assignedEventId = UUID.randomUUID();
    UUID unassignedEventId = UUID.randomUUID();
    UUID membershipId = UUID.randomUUID();

    when(repository.findActiveMembership(organizationId, accountId))
        .thenReturn(Optional.of(activeMembership(membershipId, "CHECKIN_STAFF")));
    when(repository.existsAssignedEvent(membershipId, assignedEventId)).thenReturn(true);
    when(repository.existsAssignedEvent(membershipId, unassignedEventId)).thenReturn(false);

    assertThat(service.checkEventCheckinPermission(accountId, assignedEventId, organizationId))
        .isEqualTo(new OrganizationEventAccessService.CheckinPermission(true, "CHECKIN_STAFF"));
    assertThat(service.checkEventCheckinPermission(accountId, unassignedEventId, organizationId))
        .isEqualTo(new OrganizationEventAccessService.CheckinPermission(false, ""));
  }

  @Test
  void checkEventCheckinPermissionWithoutOrganizationIdUsesAssignedEventLookup() {
    UUID accountId = UUID.randomUUID();
    UUID allowedEventId = UUID.randomUUID();
    UUID revokedEventId = UUID.randomUUID();

    when(repository.findActiveAssignedEventRole(accountId, allowedEventId))
        .thenReturn(Optional.of("EVENT_MANAGER"));
    when(repository.findActiveAssignedEventRole(accountId, revokedEventId))
        .thenReturn(Optional.empty());

    assertThat(service.checkEventCheckinPermission(accountId, allowedEventId, null))
        .isEqualTo(new OrganizationEventAccessService.CheckinPermission(true, "EVENT_MANAGER"));
    assertThat(service.checkEventCheckinPermission(accountId, revokedEventId, null))
        .isEqualTo(new OrganizationEventAccessService.CheckinPermission(false, ""));
  }

  @Test
  void checkEventCheckinPermissionDeniesWhenMembershipOrAccountInactive() {
    UUID accountId = UUID.randomUUID();
    UUID organizationId = UUID.randomUUID();
    UUID eventId = UUID.randomUUID();

    when(repository.findActiveMembership(organizationId, accountId)).thenReturn(Optional.empty());

    OrganizationEventAccessService.CheckinPermission permission =
        service.checkEventCheckinPermission(accountId, eventId, organizationId);

    assertThat(permission).isEqualTo(OrganizationEventAccessService.CheckinPermission.denied());
  }

  private ActiveOrganizationMembership membershipProjection(
      UUID membershipId, UUID organizationId, String role) {
    return new ActiveOrganizationMembership() {
      @Override
      public UUID getMembershipId() {
        return membershipId;
      }

      @Override
      public UUID getOrganizationId() {
        return organizationId;
      }

      @Override
      public String getRole() {
        return role;
      }
    };
  }

  private AssignedEventProjection assignedEventProjection(UUID membershipId, UUID eventId) {
    return new AssignedEventProjection() {
      @Override
      public UUID getMembershipId() {
        return membershipId;
      }

      @Override
      public UUID getEventId() {
        return eventId;
      }
    };
  }

  private ActiveMembership activeMembership(UUID membershipId, String role) {
    return new ActiveMembership() {
      @Override
      public UUID getMembershipId() {
        return membershipId;
      }

      @Override
      public String getRole() {
        return role;
      }
    };
  }
}
