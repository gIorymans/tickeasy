package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementHold;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SettlementHoldRepository extends JpaRepository<SettlementHold, UUID> {
  Optional<SettlementHold> findByReasonTypeAndReferenceId(
      SettlementHold.ReasonType reasonType, UUID referenceId);

  List<SettlementHold> findBySettlementIdAndStatusOrderByCreatedAtAsc(
      UUID settlementId, SettlementHold.Status status);

  List<SettlementHold> findBySettlementIdOrderByCreatedAtAsc(UUID settlementId);

  Optional<SettlementHold> findByIdAndSettlementId(UUID id, UUID settlementId);

  boolean existsBySettlementIdAndStatus(UUID settlementId, SettlementHold.Status status);

  boolean existsBySettlementIdAndReasonTypeAndReferenceIdAndStatus(
      UUID settlementId,
      SettlementHold.ReasonType reasonType,
      UUID referenceId,
      SettlementHold.Status status);

  @Query(
      "select h.settlementId, count(h) from SettlementHold h"
          + " where h.settlementId in :settlementIds and h.status = :status"
          + " group by h.settlementId")
  List<Object[]> countBySettlementIdsAndStatus(
      @Param("settlementIds") Collection<UUID> settlementIds,
      @Param("status") SettlementHold.Status status);
}
