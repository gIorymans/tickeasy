package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Order;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, UUID> {
  List<Order> findByBuyerAccountId(UUID id);

  List<Order> findByEventId(UUID id);

  List<Order> findBySessionId(UUID id);

  long countByBuyerAccountIdAndEventIdAndStatus(UUID buyerId, UUID eventId, Order.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Order o where o.id=:id")
  Optional<Order> findByIdForUpdate(@Param("id") UUID id);

  Optional<Order> findByReservationId(UUID reservationId);

  Optional<Order> findByIdAndBuyerAccountId(UUID id, UUID buyerAccountId);

  Page<Order> findByBuyerAccountId(UUID buyerAccountId, Pageable pageable);

  Page<Order> findByBuyerAccountIdAndStatus(
      UUID buyerAccountId, Order.Status status, Pageable pageable);

  /** Orders still waiting for payment whose payment time ended before {@code expiredBefore}. */
  @Query(
      """
      select o.id from Order o
      where o.status = :status and o.expiresAt <= :expiredBefore
      order by o.expiresAt
      """)
  List<UUID> findIdsByStatusAndExpiresAtBefore(
      @Param("status") Order.Status status,
      @Param("expiredBefore") Instant expiredBefore,
      Pageable pageable);
}
