package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationMembership;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationMembershipRepository
    extends JpaRepository<OrganizationMembership, UUID> {

  List<OrganizationMembership> findByOrgId(UUID orgId);

  List<OrganizationMembership> findByAccountId(UUID accountId);

  Optional<OrganizationMembership> findByOrgIdAndAccountId(UUID orgId, UUID accountId);
}
