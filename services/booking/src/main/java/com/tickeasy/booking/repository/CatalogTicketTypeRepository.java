package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.CatalogTicketType;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CatalogTicketTypeRepository extends JpaRepository<CatalogTicketType, UUID> {
  List<CatalogTicketType> findByEventId(UUID eventId);
}
