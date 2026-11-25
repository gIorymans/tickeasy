package com.tickeasy.ticketing.service;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.ticketing.model.dto.CheckinEventResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketPageResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketSearchResponse;
import com.tickeasy.ticketing.model.dto.SessionCheckinStatsResponse;
import java.util.List;
import java.util.UUID;

/** Check-in core workflows: event/session discovery, dataset download, scanning, and stats. */
public interface CheckinService {

  /** Lists events the current account is authorized to check in. */
  List<CheckinEventResponse> listCheckinEvents(UUID accountId);

  /** Lists sessions of an authorized event together with their check-in windows. */
  CheckinEventSessionsResponse listCheckinEventSessions(UserContext actor, UUID eventId);

  /** Returns a paginated offline dataset for a session after verifying staff authorization. */
  CheckinTicketPageResponse listSessionTickets(
      UserContext actor, UUID eventId, UUID sessionId, int page, int pageSize);

  /** Searches tickets of a session manually by customer name, phone, phone hash, or order ID. */
  CheckinTicketSearchResponse searchSessionTickets(
      UserContext actor, UUID eventId, UUID sessionId, String query);

  /** Evaluates and records a single online check-in scan. */
  CheckinScanResponse scanOnline(UserContext actor, CheckinScanRequest request);

  /** Reconciles an offline scan batch (up to 200 items) using First-Scan Wins. */
  CheckinScanBatchResponse syncOfflineBatch(UserContext actor, CheckinScanBatchRequest request);

  /** Returns realtime check-in counts for an authorized session. */
  SessionCheckinStatsResponse getSessionCheckinStats(UserContext actor, UUID sessionId);
}
