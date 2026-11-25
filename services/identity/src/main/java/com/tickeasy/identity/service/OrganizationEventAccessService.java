package com.tickeasy.identity.service;

import com.tickeasy.identity.repository.OrganizationEventAccessRepository;
import com.tickeasy.identity.repository.OrganizationEventAccessRepository.ActiveOrganizationMembership;
import com.tickeasy.identity.repository.OrganizationEventAccessRepository.AssignedEventProjection;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves current organization permissions directly from Identity without authorization caches.
 */
@Service
@RequiredArgsConstructor
public class OrganizationEventAccessService {
  private static final String ROLE_ORG_MANAGER = "ORG_MANAGER";

  private final OrganizationEventAccessRepository repository;

  /** Returns role and assignments from one consistent snapshot, or empty for denied access. */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public Optional<Access> resolveAccess(UUID organizationId, UUID accountId) {
    return repository
        .findActiveMembership(organizationId, accountId)
        .map(
            membership ->
                new Access(
                    membership.getRole(),
                    ROLE_ORG_MANAGER.equals(membership.getRole())
                        ? List.of()
                        : repository.findAssignedEventIds(membership.getMembershipId())));
  }

  /** Idempotently assigns an event created by an active manager; returns false when denied. */
  @Transactional
  public boolean registerCreatedEvent(UUID organizationId, UUID accountId, UUID eventId) {
    return repository.registerCreatedEvent(organizationId, accountId, eventId) == 1;
  }

  /**
   * Lists all active organization/event check-in scopes for an active account. Organization-scoped
   * managers receive {@code orgWide = true}; event-scoped staff without assignments are omitted.
   */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public List<CheckinAccess> listAccountCheckinAccess(UUID accountId) {
    List<ActiveOrganizationMembership> memberships =
        repository.findActiveMembershipsByAccountId(accountId);
    if (memberships.isEmpty()) {
      return List.of();
    }

    List<UUID> scopedMembershipIds =
        memberships.stream()
            .filter(membership -> !ROLE_ORG_MANAGER.equals(membership.getRole()))
            .map(ActiveOrganizationMembership::getMembershipId)
            .toList();

    Map<UUID, List<UUID>> assignedByMembership = new LinkedHashMap<>();
    if (!scopedMembershipIds.isEmpty()) {
      for (AssignedEventProjection assignment :
          repository.findAssignedEventIdsByMembershipIds(scopedMembershipIds)) {
        assignedByMembership
            .computeIfAbsent(assignment.getMembershipId(), ignored -> new ArrayList<>())
            .add(assignment.getEventId());
      }
    }

    List<CheckinAccess> result = new ArrayList<>();
    for (ActiveOrganizationMembership membership : memberships) {
      if (ROLE_ORG_MANAGER.equals(membership.getRole())) {
        result.add(
            new CheckinAccess(
                membership.getOrganizationId(), membership.getRole(), true, List.of()));
        continue;
      }
      List<UUID> assignedEvents =
          assignedByMembership.getOrDefault(membership.getMembershipId(), List.of());
      if (!assignedEvents.isEmpty()) {
        result.add(
            new CheckinAccess(
                membership.getOrganizationId(),
                membership.getRole(),
                false,
                List.copyOf(assignedEvents)));
      }
    }
    return List.copyOf(result);
  }

  /**
   * Checks whether an active account has check-in permission for the given event. When {@code
   * organizationId} is provided, organization managers are verified at organization scope.
   */
  @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
  public CheckinPermission checkEventCheckinPermission(
      UUID accountId, UUID eventId, UUID organizationId) {
    if (organizationId != null) {
      return repository
          .findActiveMembership(organizationId, accountId)
          .map(
              membership -> {
                if (ROLE_ORG_MANAGER.equals(membership.getRole())
                    || repository.existsAssignedEvent(membership.getMembershipId(), eventId)) {
                  return CheckinPermission.allow(membership.getRole());
                }
                return CheckinPermission.denied();
              })
          .orElseGet(CheckinPermission::denied);
    }

    return repository
        .findActiveAssignedEventRole(accountId, eventId)
        .map(CheckinPermission::allow)
        .orElseGet(CheckinPermission::denied);
  }

  /**
   * Organization role and event scope; an organization manager has all events in the organization.
   */
  public record Access(String role, List<UUID> assignedEventIds) {}

  /** Check-in scope of one active organization membership for a given account. */
  public record CheckinAccess(
      UUID organizationId, String role, boolean orgWide, List<UUID> assignedEventIds) {}

  /** Result of checking an account's check-in permission on a specific event. */
  public record CheckinPermission(boolean allowed, String role) {
    public static CheckinPermission allow(String role) {
      return new CheckinPermission(true, role);
    }

    public static CheckinPermission denied() {
      return new CheckinPermission(false, "");
    }
  }
}
