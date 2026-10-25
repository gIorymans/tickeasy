package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.RefundBatch;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundBatchRepository extends JpaRepository<RefundBatch, UUID> {
  Optional<RefundBatch> findByRefundRequestId(UUID id);
}
