package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.RefundBatch;
import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefundBatchRepository extends JpaRepository<RefundBatch, UUID> {
  Optional<RefundBatch> findByRefundRequestId(UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select b from RefundBatch b where b.id = :id")
  Optional<RefundBatch> findByIdForUpdate(@Param("id") UUID id);

  long countByEventIdAndStatusNot(UUID eventId, RefundBatch.Status status);
}
