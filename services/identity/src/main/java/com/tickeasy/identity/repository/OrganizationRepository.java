package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.VerificationStatus;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationRepository extends JpaRepository<Organization, UUID> {

  List<Organization> findByOwnerAccountId(UUID ownerAccountId);

  Optional<Organization> findByDisplayName(String displayName);

  Optional<Organization> findFirstByOwnerAccountIdOrderByCreatedAtDesc(UUID ownerAccountId);

  boolean existsByOwnerAccountIdAndVerificationStatusIn(
      UUID ownerAccountId, List<VerificationStatus> verificationStatuses);

  boolean existsByTaxCodeAndVerificationStatusInAndStatusNotAndIdNot(
      String taxCode,
      List<VerificationStatus> verificationStatuses,
      OrganizationStatus status,
      UUID id);

  boolean existsByOwnerAccountIdAndStatusNot(UUID accountId, OrganizationStatus status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  List<Organization> findByOwnerAccountIdAndStatusNot(UUID accountId, OrganizationStatus status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select organization from Organization organization where organization.id = :id")
  Optional<Organization> findByIdForUpdate(UUID id);
}
