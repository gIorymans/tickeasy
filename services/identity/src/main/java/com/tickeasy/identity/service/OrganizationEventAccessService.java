package com.tickeasy.identity.service;

import com.tickeasy.identity.repository.OrganizationEventAccessRepository;
import java.util.List;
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
                    "ORG_MANAGER".equals(membership.getRole())
                        ? List.of()
                        : repository.findAssignedEventIds(membership.getMembershipId())));
  }

  /** Idempotently assigns an event created by an active manager; returns false when denied. */
  @Transactional
  public boolean registerCreatedEvent(UUID organizationId, UUID accountId, UUID eventId) {
    return repository.registerCreatedEvent(organizationId, accountId, eventId) == 1;
  }

  /**
   * Organization role and event scope; an organization manager has all events in the organization.
   */
  public record Access(String role, List<UUID> assignedEventIds) {}
}
