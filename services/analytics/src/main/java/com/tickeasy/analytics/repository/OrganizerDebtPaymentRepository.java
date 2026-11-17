package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface OrganizerDebtPaymentRepository extends JpaRepository<OrganizerDebtPayment, UUID> {
  List<OrganizerDebtPayment> findByDebtId(UUID id);

  List<OrganizerDebtPayment> findByDebtIdOrderByRecordedAtDesc(UUID id);

  Optional<OrganizerDebtPayment> findByBankTransRef(String ref);

  boolean existsByBankTransRef(String ref);

  boolean existsByDebtIdAndStatus(UUID debtId, OrganizerDebtPayment.Status status);

  @Query(
      "select coalesce(sum(p.amount), 0) from OrganizerDebtPayment p"
          + " where p.debtId=:debtId and p.status=:status")
  long sumAmountByDebtIdAndStatus(
      @Param("debtId") UUID debtId, @Param("status") OrganizerDebtPayment.Status status);

  @Query(
      "select p.debtId, coalesce(sum(p.amount), 0) from OrganizerDebtPayment p"
          + " where p.debtId in :debtIds and p.status=:status group by p.debtId")
  List<Object[]> sumAmountByDebtIdsAndStatus(
      @Param("debtIds") Collection<UUID> debtIds,
      @Param("status") OrganizerDebtPayment.Status status);
}
