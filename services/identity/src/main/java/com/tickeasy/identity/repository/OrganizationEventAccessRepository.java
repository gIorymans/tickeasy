package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationMembership;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;

/** Reads authorization from Identity-owned data without loading personal account information. */
public interface OrganizationEventAccessRepository
    extends Repository<OrganizationMembership, UUID> {

  /** Returns the active membership and role, or empty when organization access is denied. */
  @Query(
      value =
          """
      SELECT m.id AS membershipId, r.code AS role
      FROM organization_memberships m
      JOIN accounts a ON a.id = m.account_id
      JOIN organizations o ON o.id = m.org_id
      JOIN roles r ON r.id = m.role_id
      WHERE m.org_id = :organizationId AND m.account_id = :accountId
        AND m.status = 'ACTIVE' AND a.status = 'ACTIVE' AND o.status = 'ACTIVE'
        AND r.code IN ('ORG_MANAGER', 'EVENT_MANAGER', 'CHECKIN_STAFF')
        AND r.scope IN ('ORGANIZATION', 'EVENT')
        AND (r.org_id IS NULL OR r.org_id = m.org_id)
      """,
      nativeQuery = true)
  Optional<ActiveMembership> findActiveMembership(
      @Param("organizationId") UUID organizationId, @Param("accountId") UUID accountId);

  /** Returns only event identifiers assigned to the given membership. */
  @Query(
      value =
          """
      SELECT event_id FROM event_staff_assignments
      WHERE membership_id = :membershipId ORDER BY event_id
      """,
      nativeQuery = true)
  List<UUID> findAssignedEventIds(@Param("membershipId") UUID membershipId);

  /** Returns all active organization check-in memberships for an active account. */
  @Query(
      value =
          """
      SELECT m.id AS membershipId, m.org_id AS organizationId, r.code AS role
      FROM organization_memberships m
      JOIN accounts a ON a.id = m.account_id
      JOIN organizations o ON o.id = m.org_id
      JOIN roles r ON r.id = m.role_id
      WHERE m.account_id = :accountId
        AND m.status = 'ACTIVE' AND a.status = 'ACTIVE' AND o.status = 'ACTIVE'
        AND r.code IN ('ORG_MANAGER', 'EVENT_MANAGER', 'CHECKIN_STAFF')
        AND r.scope IN ('ORGANIZATION', 'EVENT')
        AND (r.org_id IS NULL OR r.org_id = m.org_id)
      ORDER BY m.org_id, m.id
      """,
      nativeQuery = true)
  List<ActiveOrganizationMembership> findActiveMembershipsByAccountId(
      @Param("accountId") UUID accountId);

  /** Batch-loads assigned event identifiers for multiple memberships. */
  @Query(
      value =
          """
      SELECT membership_id AS membershipId, event_id AS eventId
      FROM event_staff_assignments
      WHERE membership_id IN (:membershipIds)
      ORDER BY membership_id, event_id
      """,
      nativeQuery = true)
  List<AssignedEventProjection> findAssignedEventIdsByMembershipIds(
      @Param("membershipIds") Collection<UUID> membershipIds);

  /** Checks whether a membership is explicitly assigned to the given event. */
  @Query(
      value =
          """
      SELECT EXISTS(
          SELECT 1 FROM event_staff_assignments
          WHERE membership_id = :membershipId AND event_id = :eventId
      )
      """,
      nativeQuery = true)
  boolean existsAssignedEvent(
      @Param("membershipId") UUID membershipId, @Param("eventId") UUID eventId);

  /**
   * Resolves the highest-precedence active check-in role for an account explicitly assigned to the
   * given event across any active organization.
   */
  @Query(
      value =
          """
      SELECT r.code
      FROM event_staff_assignments esa
      JOIN organization_memberships m ON m.id = esa.membership_id
      JOIN accounts a ON a.id = m.account_id
      JOIN organizations o ON o.id = m.org_id
      JOIN roles r ON r.id = m.role_id
      WHERE m.account_id = :accountId
        AND esa.event_id = :eventId
        AND m.status = 'ACTIVE' AND a.status = 'ACTIVE' AND o.status = 'ACTIVE'
        AND r.code IN ('ORG_MANAGER', 'EVENT_MANAGER', 'CHECKIN_STAFF')
        AND r.scope IN ('ORGANIZATION', 'EVENT')
        AND (r.org_id IS NULL OR r.org_id = m.org_id)
      ORDER BY CASE r.code
        WHEN 'ORG_MANAGER' THEN 1
        WHEN 'EVENT_MANAGER' THEN 2
        ELSE 3
      END
      LIMIT 1
      """,
      nativeQuery = true)
  Optional<String> findActiveAssignedEventRole(
      @Param("accountId") UUID accountId, @Param("eventId") UUID eventId);

  /**
   * Atomically authorizes and registers the creator; repeats preserve original assignment audit.
   * Returns one for an authorized insert/upsert, zero for denied access.
   */
  @Modifying
  @Query(
      value =
          """
      INSERT INTO event_staff_assignments (membership_id, event_id, assigned_by, assigned_at)
      SELECT m.id, :eventId, :accountId, CURRENT_TIMESTAMP
      FROM organization_memberships m
      JOIN accounts a ON a.id = m.account_id
      JOIN organizations o ON o.id = m.org_id
      JOIN roles r ON r.id = m.role_id
      WHERE m.org_id = :organizationId AND m.account_id = :accountId
        AND m.status = 'ACTIVE' AND a.status = 'ACTIVE' AND o.status = 'ACTIVE'
        AND r.code IN ('ORG_MANAGER', 'EVENT_MANAGER')
        AND r.scope IN ('ORGANIZATION', 'EVENT')
        AND (r.org_id IS NULL OR r.org_id = m.org_id)
      ON CONFLICT (membership_id, event_id) DO UPDATE SET event_id = EXCLUDED.event_id
      """,
      nativeQuery = true)
  int registerCreatedEvent(
      @Param("organizationId") UUID organizationId,
      @Param("accountId") UUID accountId,
      @Param("eventId") UUID eventId);

  /** Minimal membership data required for authorization. */
  interface ActiveMembership {
    UUID getMembershipId();

    String getRole();
  }

  /** Active organization membership projection used for cross-organization check-in lookup. */
  interface ActiveOrganizationMembership {
    UUID getMembershipId();

    UUID getOrganizationId();

    String getRole();
  }

  /** Membership-to-event assignment projection for batch loading. */
  interface AssignedEventProjection {
    UUID getMembershipId();

    UUID getEventId();
  }
}
