package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.Settlement;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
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
}
