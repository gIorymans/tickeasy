package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationInvitation;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationInvitationRepository
    extends JpaRepository<OrganizationInvitation, UUID> {

  Optional<OrganizationInvitation> findByTokenHash(String tokenHash);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from OrganizationInvitation i where i.tokenHash = :tokenHash")
  Optional<OrganizationInvitation> findByTokenHashForUpdate(@Param("tokenHash") String tokenHash);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from OrganizationInvitation i where i.id = :id and i.orgId = :orgId")
  Optional<OrganizationInvitation> findByIdAndOrgIdForUpdate(
      @Param("id") UUID id, @Param("orgId") UUID orgId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "select i from OrganizationInvitation i where i.orgId = :orgId and i.id in :ids"
          + " order by i.id")
  List<OrganizationInvitation> findAllByOrgIdAndIdInForUpdate(
      @Param("orgId") UUID orgId, @Param("ids") Collection<UUID> ids);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "select i from OrganizationInvitation i"
          + " where i.orgId = :orgId and i.email = :email and i.status = :status")
  Optional<OrganizationInvitation> findByOrgIdAndEmailAndStatusForUpdate(
      @Param("orgId") UUID orgId,
      @Param("email") String email,
      @Param("status") OrganizationInvitationStatus status);

  Page<OrganizationInvitation> findByOrgId(UUID orgId, Pageable pageable);

  Page<OrganizationInvitation> findByOrgIdAndStatus(
      UUID orgId, OrganizationInvitationStatus status, Pageable pageable);

  @Query(
      "select i from OrganizationInvitation i where i.orgId = :orgId"
          + " and i.status = com.tickeasy.identity.model.enums.OrganizationInvitationStatus.PENDING"
          + " and i.expiresAt > :now")
  Page<OrganizationInvitation> findOpenByOrgId(
      @Param("orgId") UUID orgId, @Param("now") Instant now, Pageable pageable);

  @Query(
      "select i from OrganizationInvitation i where i.orgId = :orgId and ("
          + "i.status = com.tickeasy.identity.model.enums.OrganizationInvitationStatus.EXPIRED"
          + " or (i.status = com.tickeasy.identity.model.enums.OrganizationInvitationStatus.PENDING"
          + " and i.expiresAt <= :now))")
  Page<OrganizationInvitation> findExpiredByOrgId(
      @Param("orgId") UUID orgId, @Param("now") Instant now, Pageable pageable);
}
