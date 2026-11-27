package com.tickeasy.analytics.model.dto.dashboard;

import java.time.LocalDate;
import java.util.List;

public record AdminDashboardGmvResponse(
    LocalDate from,
    LocalDate to,
    LocalDate previousFrom,
    LocalDate previousTo,
    String currency,
    long totalGmv,
    long previousTotalGmv,
    long totalPlatformFeeRevenue,
    List<GmvDailyPoint> points) {

  public record GmvDailyPoint(
      LocalDate date,
      LocalDate previousDate,
      long gmv,
      long previousGmv,
      long platformFeeRevenue,
      int totalOrders,
      int ticketsSold,
      int ticketsRefunded) {}
}
