package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.Refund;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface RefundRepository extends JpaRepository<Refund, UUID> {
  Optional<Refund> findByIdempotencyKey(String key);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select r from Refund r where r.id = :id")
  Optional<Refund> findByIdForUpdate(@Param("id") UUID id);

  List<Refund> findByOrderCancellationId(UUID id);

  List<Refund> findByOrderIdAndSourceTypeAndStatus(
      UUID orderId, Refund.SourceType sourceType, Refund.Status status);

  List<Refund> findByRefundRequestIdAndOrderId(UUID requestId, UUID orderId);

  List<Refund> findByRefundBatchId(UUID id);

  List<Refund> findByStatusAndNextRetryAtLessThanEqual(Refund.Status status, Instant now);

  Optional<Refund> findByProviderAndProviderRefundId(PaymentMethod.Provider provider, String id);

  @Query(
      "select coalesce(sum(r.refundAmount),0) from Refund r"
          + " where r.transactionId=:id and r.status in :statuses")
  long sumRefundedByTransaction(
      @Param("id") UUID id, @Param("statuses") Collection<Refund.Status> statuses);
}
