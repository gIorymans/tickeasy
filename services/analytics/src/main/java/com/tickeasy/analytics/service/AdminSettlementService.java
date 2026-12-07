package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementExportResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementSummaryResponse;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementExportRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementNoteRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface AdminSettlementService {

  /**
   * One page of settlements.
   *
   * @param nearPayoutDue only unpaid settlements whose payout is due within three days or overdue
   */
  PageResponse<AdminSettlementSummaryResponse> list(
      String status,
      UUID orgId,
      UUID eventId,
      String keyword,
      boolean nearPayoutDue,
      SortablePageRequest pageRequest);

  AdminSettlementDetailResponse get(UUID settlementId);

  AdminSettlementDetailResponse approve(UUID settlementId, UUID actorId);

  AdminSettlementHoldResponse addHold(
      UUID settlementId, UUID actorId, CreateSettlementHoldRequest request);

  AdminSettlementHoldResponse releaseHold(UUID settlementId, UUID holdId);

  AdminSettlementPayoutResponse recordPayout(
      UUID settlementId, UUID actorId, CreateSettlementPayoutRequest request, MultipartFile proof);

  AdminSettlementNoteResponse addNote(
      UUID settlementId, UUID actorId, CreateSettlementNoteRequest request);

  AdminSettlementExportResponse createExport(UUID actorId, CreateSettlementExportRequest request);
}
