package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.enums.MembershipStatus;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Batch membership lookup for the admin account list. */
public interface AdminAccountMembershipRepository extends Repository<OrganizationMembership, UUID> {

  /** Memberships of the given accounts in the given status; an ACTIVE account has at most one. */
  @Query(
      "select membership from OrganizationMembership membership"
          + " where membership.accountId in :accountIds and membership.status = :status")
  List<OrganizationMembership> findByAccountIds(
      Collection<UUID> accountIds, MembershipStatus status);
}
