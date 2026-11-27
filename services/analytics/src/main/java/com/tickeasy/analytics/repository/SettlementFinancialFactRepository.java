package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SettlementFinancialFactRepository
    extends JpaRepository<SettlementFinancialFact, UUID> {
  Optional<SettlementFinancialFact> findBySourceEventId(UUID id);

  List<SettlementFinancialFact> findByEventId(UUID id);

  boolean existsByOrderIdAndFactType(UUID orderId, SettlementFinancialFact.Type factType);

  Optional<SettlementFinancialFact> findByOrderIdAndFactType(
      UUID orderId, SettlementFinancialFact.Type factType);

  @Query(
      """
      SELECT f.eventId, COALESCE(SUM(f.platformFeeAmount), 0)
      FROM SettlementFinancialFact f
      WHERE f.factType = :factType
        AND f.eventId IN :eventIds
        AND f.occurredAt >= :fromInclusive
        AND f.occurredAt < :toExclusive
      GROUP BY f.eventId
      """)
  List<Object[]> sumPlatformFeeByEventIdsAndFactTypeBetween(
      @Param("eventIds") Collection<UUID> eventIds,
      @Param("factType") SettlementFinancialFact.Type factType,
      @Param("fromInclusive") Instant fromInclusive,
      @Param("toExclusive") Instant toExclusive);
}
