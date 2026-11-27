package com.tickeasy.analytics.model.dto.reporting;

import java.util.List;

public record EventCheckinStatsResponse(
    String eventId,
    int totalTickets,
    int checkedInTickets,
    double checkinRatePercent,
    List<EventOverviewReportResponse.SessionCheckinItem> sessions) {}
