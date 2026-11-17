package com.tickeasy.analytics.organizer.service;

import com.tickeasy.analytics.organizer.dto.settlement.SettlementDetailResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementStatementResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import java.util.UUID;

/**
 * Settlements of the caller's organization, readable by organization managers only. A settlement of
 * another organization is reported as not found.
 */
public interface OrganizerSettlementService {

  /**
   * Lists settlements, newest first by default.
   *
   * @param status optional settlement status filter
   * @param eventId optional event filter
   * @param pageRequest sortable by {@code createdAt}, {@code calculatedAt} or {@code payoutDueAt}
   */
  PageResponse<SettlementSummaryResponse> list(
      UUID organizationId,
      UUID actorId,
      String status,
      UUID eventId,
      SortablePageRequest pageRequest);

  SettlementDetailResponse get(UUID organizationId, UUID actorId, UUID settlementId);

  SettlementStatementResponse getStatement(UUID organizationId, UUID actorId, UUID settlementId);
}
