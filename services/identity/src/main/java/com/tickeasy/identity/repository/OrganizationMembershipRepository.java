package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.enums.MembershipStatus;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationMembershipRepository
    extends JpaRepository<OrganizationMembership, UUID> {

  List<OrganizationMembership> findByOrgId(UUID orgId);

  List<OrganizationMembership> findByOrgIdAndStatus(UUID orgId, MembershipStatus status);

  List<OrganizationMembership> findByOrgIdInAndStatusAndIsRepresentativeTrue(
      Collection<UUID> orgIds, MembershipStatus status);

  List<OrganizationMembership> findByAccountId(UUID accountId);

  boolean existsByAccountIdAndStatus(UUID accountId, MembershipStatus status);

  Optional<OrganizationMembership> findFirstByAccountIdAndStatus(
      UUID accountId, MembershipStatus status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  List<OrganizationMembership> findByAccountIdAndStatus(UUID accountId, MembershipStatus status);

  boolean existsByAccountIdAndStatusAndIsRepresentativeTrue(
      UUID accountId, MembershipStatus status);

  Optional<OrganizationMembership> findByOrgIdAndAccountId(UUID orgId, UUID accountId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select m from OrganizationMembership m where m.id = :id")
  Optional<OrganizationMembership> findByIdForUpdate(@Param("id") UUID id);
}
