package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementPayout;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface SettlementPayoutRepository extends JpaRepository<SettlementPayout, UUID> {
  List<SettlementPayout> findBySettlementId(UUID id);

  List<SettlementPayout> findBySettlementIdOrderByPaidAtAsc(UUID id);

  Optional<SettlementPayout> findByBankTransRef(String ref);

  // Every recorded payout is a confirmed transfer, so their sum is paid_amount.
  @Query(
      "select coalesce(sum(p.amount), 0) from SettlementPayout p"
          + " where p.settlementId=:settlementId")
  long sumAmountBySettlementId(@Param("settlementId") UUID settlementId);

  @Query(
      "select p.settlementId, coalesce(sum(p.amount), 0) from SettlementPayout p"
          + " where p.settlementId in :settlementIds group by p.settlementId")
  List<Object[]> sumAmountBySettlementIds(@Param("settlementIds") Collection<UUID> settlementIds);
}
