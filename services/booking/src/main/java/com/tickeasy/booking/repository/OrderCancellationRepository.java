package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.OrderCancellation;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface OrderCancellationRepository extends JpaRepository<OrderCancellation, UUID> {
  Optional<OrderCancellation> findByOrderId(UUID id);

  Optional<OrderCancellation> findByIdempotencyKey(String key);
}
