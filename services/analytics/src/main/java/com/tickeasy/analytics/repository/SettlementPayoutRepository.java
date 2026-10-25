package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementPayout;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementPayoutRepository extends JpaRepository<SettlementPayout, UUID> {
  List<SettlementPayout> findBySettlementId(UUID id);

  Optional<SettlementPayout> findByBankTransRef(String ref);
}
