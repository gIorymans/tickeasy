package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SettlementNote;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SettlementNoteRepository extends JpaRepository<SettlementNote, UUID> {
  List<SettlementNote> findBySettlementIdOrderByCreatedAtDesc(UUID settlementId);
}
