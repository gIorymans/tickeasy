package com.tickeasy.analytics.model.dto.dashboard;

import java.time.LocalDate;

public record AdminDashboardSummaryResponse(
    LocalDate from,
    LocalDate to,
    LocalDate previousFrom,
    LocalDate previousTo,
    String currency,
    PeriodMetrics current,
    PeriodMetrics previous) {

  public record PeriodMetrics(
      long gmv,
      long platformFeeRevenue,
      int totalOrders,
      int ticketsSold,
      int ticketsRefunded,
      int newOrganizersCount,
      int newEventsCount) {}
}
