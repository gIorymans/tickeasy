package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.*;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface RefundRepository extends JpaRepository<Refund, UUID> {
  Optional<Refund> findByIdempotencyKey(String key);

  List<Refund> findByOrderCancellationId(UUID id);

  List<Refund> findByRefundRequestIdAndOrderId(UUID requestId, UUID orderId);

  List<Refund> findByRefundBatchId(UUID id);

  List<Refund> findByStatusAndNextRetryAtLessThanEqual(Refund.Status status, Instant now);

  Optional<Refund> findByProviderAndProviderRefundId(PaymentMethod.Provider provider, String id);

  @Query(
      "select coalesce(sum(r.refundAmount),0) from Refund r where r.transactionId=:id and r.status in :statuses")
  long sumRefundedByTransaction(
      @Param("id") UUID id, @Param("statuses") Collection<Refund.Status> statuses);
}
