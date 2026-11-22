package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationContentRemoval;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationContentRemovalRepository
    extends JpaRepository<OrganizationContentRemoval, UUID> {

  /** Newest takedown first. */
  List<OrganizationContentRemoval> findByOrgIdOrderByRemovedAtDesc(UUID orgId);
}
