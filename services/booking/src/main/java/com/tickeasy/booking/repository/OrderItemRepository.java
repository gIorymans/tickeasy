package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.OrderItem;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderItemRepository extends JpaRepository<OrderItem, UUID> {
  List<OrderItem> findByOrderId(UUID id);

  List<OrderItem> findBySessionId(UUID id);

  boolean existsBySessionIdAndSessionSeatIdAndStatus(
      UUID sessionId, String seatId, OrderItem.Status status);
}
