package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.OrderCancellation;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderCancellationRepository extends JpaRepository<OrderCancellation, UUID> {
  Optional<OrderCancellation> findByOrderId(UUID id);

  Optional<OrderCancellation> findByIdempotencyKey(String key);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from OrderCancellation c where c.id = :id")
  Optional<OrderCancellation> findByIdForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select c from OrderCancellation c where c.orderId = :orderId")
  Optional<OrderCancellation> findByOrderIdForUpdate(@Param("orderId") UUID orderId);

  @Query(
      """
      select count(c) from OrderCancellation c, Order o
      where c.orderId = o.id
        and o.eventId = :eventId
        and c.status in :statuses
      """)
  long countByEventIdAndStatusIn(
      @Param("eventId") UUID eventId,
      @Param("statuses") Collection<OrderCancellation.Status> statuses);

  @Query(
      """
      select (count(c) > 0) from OrderCancellation c, Order o
      where c.orderId = o.id
        and o.buyerAccountId = :buyerAccountId
        and c.status in :statuses
      """)
  boolean existsByBuyerAccountIdAndStatusIn(
      @Param("buyerAccountId") UUID buyerAccountId,
      @Param("statuses") Collection<OrderCancellation.Status> statuses);
}
