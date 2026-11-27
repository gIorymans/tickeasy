package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.reporting.EventCheckinStatsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventOverviewReportResponse;
import com.tickeasy.analytics.model.dto.reporting.EventSalesDailyResponse;
import java.time.LocalDate;
import java.util.UUID;

public interface EventReportingService {

  EventOverviewReportResponse getOverview(UUID organizationId, UUID actorId, UUID eventId);

  EventSalesDailyResponse getSalesDaily(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      LocalDate from,
      LocalDate to,
      String ticketClassId);

  EventCheckinStatsResponse getCheckinStats(UUID organizationId, UUID actorId, UUID eventId);
}
