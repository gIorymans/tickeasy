package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementExport;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementExportRepository extends JpaRepository<SettlementExport, UUID> {}
