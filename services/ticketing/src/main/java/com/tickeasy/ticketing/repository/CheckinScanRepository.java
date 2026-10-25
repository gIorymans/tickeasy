package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.CheckinScan;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CheckinScanRepository extends JpaRepository<CheckinScan, UUID> {
  List<CheckinScan> findByTicketId(UUID id);

  List<CheckinScan> findBySyncBatchId(String id);
}
