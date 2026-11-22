package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationSuspension;
import com.tickeasy.identity.model.enums.OrganizationSuspensionStatus;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationSuspensionRepository
    extends JpaRepository<OrganizationSuspension, UUID> {

  Optional<OrganizationSuspension> findByOrgIdAndStatus(
      UUID orgId, OrganizationSuspensionStatus status);

  /** Newest suspension first. */
  List<OrganizationSuspension> findByOrgIdOrderBySuspendedAtDesc(UUID orgId);
}
