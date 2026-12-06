package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefundBatchItemRepository extends JpaRepository<RefundBatchItem, UUID> {
  Page<RefundBatchItem> findByRefundBatchIdAndStatus(
      UUID id, RefundBatchItem.Status status, Pageable pageable);

  Optional<RefundBatchItem> findByRefundRequestIdAndOrderId(UUID requestId, UUID orderId);

  Optional<RefundBatchItem> findByIdempotencyKey(String key);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from RefundBatchItem i where i.id = :id")
  Optional<RefundBatchItem> findByIdForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select i from RefundBatchItem i where i.id = :id and i.refundBatchId = :batchId")
  Optional<RefundBatchItem> findByIdAndRefundBatchIdForUpdate(
      @Param("id") UUID id, @Param("batchId") UUID batchId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "select i from RefundBatchItem i where i.refundRequestId = :requestId and i.orderId = :orderId")
  Optional<RefundBatchItem> findByRefundRequestIdAndOrderIdForUpdate(
      @Param("requestId") UUID requestId, @Param("orderId") UUID orderId);

  List<RefundBatchItem> findByRefundBatchIdOrderByCreatedAtAscIdAsc(UUID refundBatchId);

  List<RefundBatchItem> findByOrderId(UUID orderId);

  List<RefundBatchItem> findByOrderIdAndStatus(UUID orderId, RefundBatchItem.Status status);

  boolean existsByOrderIdAndStatusNot(UUID orderId, RefundBatchItem.Status status);

  @Query(
      """
      select (count(i) > 0) from RefundBatchItem i, Order o
      where i.orderId = o.id
        and o.buyerAccountId = :buyerAccountId
        and i.status <> :status
      """)
  boolean existsByBuyerAccountIdAndStatusNot(
      @Param("buyerAccountId") UUID buyerAccountId, @Param("status") RefundBatchItem.Status status);

  @Query(
      """
            select i.id from RefundBatchItem i, RefundBatch b
            where i.refundBatchId = b.id
              and b.status = :batchStatus
              and i.status = :itemStatus
            order by i.createdAt asc, i.id asc
            """)
  List<UUID> findItemIdsByBatchStatusAndItemStatus(
      @Param("batchStatus") RefundBatch.Status batchStatus,
      @Param("itemStatus") RefundBatchItem.Status itemStatus,
      Pageable pageable);
}
