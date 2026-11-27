package com.tickeasy.analytics.model.dto.dashboard;

import java.time.LocalDate;
import java.util.List;

public record AdminDashboardTopEventsResponse(
    LocalDate from,
    LocalDate to,
    String sortBy,
    int limit,
    String currency,
    List<TopEventItem> items) {

  public record TopEventItem(
      String eventId,
      String organizationId,
      String eventNameVi,
      String eventNameEn,
      long gmv,
      long netAmount,
      long refundedAmount,
      int ticketsSold,
      int ticketsRefunded,
      long platformFeeAmount) {}
}
