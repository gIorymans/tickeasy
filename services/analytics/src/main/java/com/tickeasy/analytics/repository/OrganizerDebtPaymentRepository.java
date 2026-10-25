package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrganizerDebtPaymentRepository extends JpaRepository<OrganizerDebtPayment, UUID> {
  List<OrganizerDebtPayment> findByDebtId(UUID id);

  Optional<OrganizerDebtPayment> findByBankTransRef(String ref);
}
