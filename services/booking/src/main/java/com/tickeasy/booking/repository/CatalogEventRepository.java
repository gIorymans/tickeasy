package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.CatalogEvent;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CatalogEventRepository extends JpaRepository<CatalogEvent, UUID> {}
