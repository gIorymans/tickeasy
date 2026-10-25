package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.RefundBatchItem;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface RefundBatchItemRepository extends JpaRepository<RefundBatchItem, UUID> {
  Page<RefundBatchItem> findByRefundBatchIdAndStatus(
      UUID id, RefundBatchItem.Status status, Pageable pageable);

  Optional<RefundBatchItem> findByRefundRequestIdAndOrderId(UUID requestId, UUID orderId);

  Optional<RefundBatchItem> findByIdempotencyKey(String key);
}
