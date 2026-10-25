package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrganizerDebtRepository extends JpaRepository<OrganizerDebt, UUID> {
  Optional<OrganizerDebt> findBySettlementId(UUID id);

  List<OrganizerDebt> findByOrgId(UUID id);
}
