package com.tickeasy.analytics.model.dto.reporting;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record EventOverviewReportResponse(
    String eventId,
    String currency,
    LocalDate salesFrom,
    LocalDate salesThrough,
    Instant updatedAt,
    Instant serverTime,
    Summary summary,
    List<TicketClassBreakdown> ticketClasses,
    List<DailySaleItem> dailySales,
    List<SessionCheckinItem> sessions) {

  public record Summary(
      int totalTicketsSold,
      int totalTicketsRefunded,
      long grossAmount,
      long refundedAmount,
      long netAmount,
      int totalIssuedTickets,
      int totalCheckedInTickets,
      double checkinRatePercent) {}

  public record TicketClassBreakdown(
      String ticketClassId,
      String ticketClassName,
      int ticketsSold,
      int ticketsRefunded,
      long grossAmount,
      long refundedAmount,
      long netAmount) {}

  public record DailySaleItem(
      String ticketClassId,
      String ticketClassName,
      LocalDate salesDate,
      int ticketsSold,
      int ticketsRefunded,
      long grossAmount,
      long refundedAmount,
      long netAmount) {}

  public record SessionCheckinItem(
      String sessionId,
      int sessionNo,
      String status,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      int totalTickets,
      int checkedInTickets,
      double checkinRatePercent,
      Instant updatedAt) {}
}
