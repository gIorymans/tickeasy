package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementLine;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SettlementRepository
    extends JpaRepository<Settlement, UUID>, JpaSpecificationExecutor<Settlement> {
  Optional<Settlement> findByEventId(UUID id);

  List<Settlement> findByOrgId(UUID id);

  Optional<Settlement> findByIdAndOrgId(UUID id, UUID orgId);

  List<Settlement> findByStatusIn(Collection<Settlement.Status> statuses);

  boolean existsByOrgIdAndStatusIn(UUID orgId, Collection<Settlement.Status> statuses);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from Settlement s where s.id=:id")
  Optional<Settlement> findByIdForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from Settlement s where s.eventId=:eventId")
  Optional<Settlement> findByEventIdForUpdate(@Param("eventId") UUID eventId);

  @Query(value = "SELECT nextval('settlement_number_seq')", nativeQuery = true)
  long nextSettlementNumber();

  /** Settlements calculated before milestone D was stored; a payout deadline implies a D exists. */
  List<Settlement> findByLastSessionEndsAtIsNullAndPayoutDueAtIsNotNull();

  /** Settlements whose gross ticket sales are not yet split by ticket class. */
  default List<Settlement> findWithTicketSalesNotSplitByClass(
      Collection<Settlement.Status> statuses) {
    return findWithLinesWithoutTicketClass(statuses, SettlementLine.Type.TICKET_SALE);
  }

  @Query(
      "select s from Settlement s where s.status in :statuses and exists ("
          + "select 1 from SettlementLine l where l.settlementId = s.id"
          + " and l.itemType = :itemType and l.ticketClassId is null)")
  List<Settlement> findWithLinesWithoutTicketClass(
      @Param("statuses") Collection<Settlement.Status> statuses,
      @Param("itemType") SettlementLine.Type itemType);

  @Modifying
  @Query(
      "update Settlement s set s.lastSessionEndsAt = :endsAt"
          + " where s.id = :id and s.lastSessionEndsAt is null")
  int fillLastSessionEndsAt(@Param("id") UUID id, @Param("endsAt") Instant endsAt);
}
