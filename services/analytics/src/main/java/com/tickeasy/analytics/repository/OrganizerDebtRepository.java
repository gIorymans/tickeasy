package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrganizerDebtRepository
    extends JpaRepository<OrganizerDebt, UUID>, JpaSpecificationExecutor<OrganizerDebt> {
  Optional<OrganizerDebt> findBySettlementId(UUID id);

  List<OrganizerDebt> findByOrgId(UUID id);

  Optional<OrganizerDebt> findByIdAndOrgId(UUID id, UUID orgId);

  boolean existsByOrgIdAndStatus(UUID orgId, OrganizerDebt.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from OrganizerDebt d where d.id=:id")
  Optional<OrganizerDebt> findByIdForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from OrganizerDebt d where d.settlementId=:settlementId")
  Optional<OrganizerDebt> findBySettlementIdForUpdate(@Param("settlementId") UUID settlementId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select d from OrganizerDebt d where d.id=:id and d.orgId=:orgId")
  Optional<OrganizerDebt> findByIdAndOrgIdForUpdate(
      @Param("id") UUID id, @Param("orgId") UUID orgId);

  @Query(
      "select coalesce(sum(d.amount), 0) from OrganizerDebt d"
          + " where d.orgId=:orgId and d.status=:status")
  long sumAmountByOrgIdAndStatus(
      @Param("orgId") UUID orgId, @Param("status") OrganizerDebt.Status status);
}
