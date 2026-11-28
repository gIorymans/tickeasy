package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrganizerDebtPaymentRepository extends JpaRepository<OrganizerDebtPayment, UUID> {
  List<OrganizerDebtPayment> findByDebtId(UUID id);

  List<OrganizerDebtPayment> findByDebtIdOrderByRecordedAtDesc(UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from OrganizerDebtPayment p where p.id=:id")
  Optional<OrganizerDebtPayment> findByIdForUpdate(@Param("id") UUID id);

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
