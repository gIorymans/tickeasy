package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Organization;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationRepository extends JpaRepository<Organization, UUID> {

  List<Organization> findByOwnerAccountId(UUID ownerAccountId);

  Optional<Organization> findByDisplayName(String displayName);
}
