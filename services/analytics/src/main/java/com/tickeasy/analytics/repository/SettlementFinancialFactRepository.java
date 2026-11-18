package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementFinancialFactRepository
    extends JpaRepository<SettlementFinancialFact, UUID> {
  Optional<SettlementFinancialFact> findBySourceEventId(UUID id);

  List<SettlementFinancialFact> findByEventId(UUID id);

  boolean existsByOrderIdAndFactType(UUID orderId, SettlementFinancialFact.Type factType);
}
