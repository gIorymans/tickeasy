package com.tickeasy.analytics.model.dto.reporting;

import java.time.LocalDate;
import java.util.List;

public record EventSalesDailyResponse(
    String eventId,
    LocalDate from,
    LocalDate to,
    String currency,
    int totalTicketsSold,
    int totalTicketsRefunded,
    long totalGrossAmount,
    long totalRefundedAmount,
    long totalNetAmount,
    List<EventOverviewReportResponse.DailySaleItem> items) {}
