package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementApprovalRevocationRepository
    extends JpaRepository<SettlementApprovalRevocation, UUID> {
  List<SettlementApprovalRevocation> findBySettlementIdOrderByRevokedAtDesc(UUID settlementId);
}
