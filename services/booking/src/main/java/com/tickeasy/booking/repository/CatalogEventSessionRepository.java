package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.CatalogEventSession;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CatalogEventSessionRepository extends JpaRepository<CatalogEventSession, UUID> {
  List<CatalogEventSession> findByEventId(UUID eventId);
}
