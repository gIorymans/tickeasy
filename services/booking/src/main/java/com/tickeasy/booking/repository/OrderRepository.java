package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Order;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, UUID> {
  List<Order> findByBuyerAccountId(UUID id);

  List<Order> findByEventId(UUID id);

  List<Order> findBySessionId(UUID id);

  long countByBuyerAccountIdAndEventIdAndStatus(UUID buyerId, UUID eventId, Order.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Order o where o.id=:id")
  Optional<Order> findByIdForUpdate(@Param("id") UUID id);
}
