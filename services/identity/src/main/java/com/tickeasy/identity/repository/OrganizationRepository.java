package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.VerificationStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationRepository
    extends JpaRepository<Organization, UUID>, JpaSpecificationExecutor<Organization> {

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

  long countByVerificationStatusIn(Collection<VerificationStatus> verificationStatuses);

  long countByVerificationStatusInAndSubmittedAtBefore(
      Collection<VerificationStatus> verificationStatuses, Instant submittedBefore);

  /**
   * Admin quick search over submitted applications and organizations by name or tax code prefix.
   * Both patterns are LIKE patterns escaped with '!'; {@code namePattern} is lowercase.
   */
  @Query(
      """
      select organization from Organization organization
      where organization.verificationStatus <> com.tickeasy.identity.model.enums.VerificationStatus.DRAFT
        and (lower(organization.legalName) like :namePattern escape '!'
          or lower(organization.displayName) like :namePattern escape '!'
          or organization.taxCode like :taxCodePattern escape '!')
      order by organization.legalName
      """)
  List<Organization> searchSubmitted(String namePattern, String taxCodePattern, Pageable pageable);
}
