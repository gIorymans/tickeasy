package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.CheckinScan;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CheckinScanRepository extends JpaRepository<CheckinScan, UUID> {
  List<CheckinScan> findByTicketId(UUID id);

  List<CheckinScan> findBySyncBatchId(String id);

  /** Demotes an earlier {@code ACCEPTED} scan when First-Scan Wins elects an earlier scan. */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update CheckinScan s set s.result = :newResult "
          + "where s.ticketId = :ticketId and s.result = :previousResult")
  int updateResultByTicketIdAndResult(
      @Param("ticketId") UUID ticketId,
      @Param("previousResult") String previousResult,
      @Param("newResult") String newResult);
}
