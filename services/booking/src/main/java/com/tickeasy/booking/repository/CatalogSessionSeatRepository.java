package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.CatalogSessionSeat;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CatalogSessionSeatRepository extends JpaRepository<CatalogSessionSeat, UUID> {
  List<CatalogSessionSeat> findBySessionId(UUID sessionId);
}
