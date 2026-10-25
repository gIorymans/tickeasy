package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.Settlement;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface SettlementRepository extends JpaRepository<Settlement, UUID> {
  Optional<Settlement> findByEventId(UUID id);

  List<Settlement> findByOrgId(UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select s from Settlement s where s.id=:id")
  Optional<Settlement> findByIdForUpdate(@Param("id") UUID id);
}
