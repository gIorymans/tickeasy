package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementHold;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementHoldRepository extends JpaRepository<SettlementHold, UUID> {
  Optional<SettlementHold> findByReasonTypeAndReferenceId(
      SettlementHold.ReasonType reasonType, UUID referenceId);

  List<SettlementHold> findBySettlementIdAndStatusOrderByCreatedAtAsc(
      UUID settlementId, SettlementHold.Status status);

  boolean existsBySettlementIdAndStatus(UUID settlementId, SettlementHold.Status status);
}
