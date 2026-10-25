package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementLine;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementLineRepository extends JpaRepository<SettlementLine, UUID> {
  List<SettlementLine> findBySettlementId(UUID id);
}
