package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardGmvResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardSummaryResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardTopEventsResponse;
import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import com.tickeasy.analytics.service.AdminDashboardService;
import com.tickeasy.analytics.service.support.AnalyticsReadQueryService;
import com.tickeasy.analytics.service.support.AnalyticsReportingSupport;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AdminDashboardServiceImpl implements AdminDashboardService {

  private static final int MIN_TOP_EVENTS_LIMIT = 1;
  private static final int MAX_TOP_EVENTS_LIMIT = 50;

  private final AnalyticsReadQueryService queryService;
  private final CatalogEventPort catalogEventPort;
  private final Clock clock;

  @Override
  public AdminDashboardSummaryResponse getSummary(LocalDate from, LocalDate to) {
    AnalyticsReportingSupport.DateRange range =
        AnalyticsReportingSupport.resolveDateRange(from, to, clock);
    AnalyticsReadQueryService.DashboardPeriodStats stats =
        queryService.loadDashboardPeriodStats(
            range.from(), range.to(), range.previousFrom(), range.previousTo());

    return new AdminDashboardSummaryResponse(
        range.from(),
        range.to(),
        range.previousFrom(),
        range.previousTo(),
        AnalyticsReportingSupport.CURRENCY,
        aggregateMetrics(stats.current()),
        aggregateMetrics(stats.previous()));
  }

  @Override
  public AdminDashboardGmvResponse getGmvSeries(LocalDate from, LocalDate to) {
    AnalyticsReportingSupport.DateRange range =
        AnalyticsReportingSupport.resolveDateRange(from, to, clock);
    AnalyticsReadQueryService.DashboardPeriodStats stats =
        queryService.loadDashboardPeriodStats(
            range.from(), range.to(), range.previousFrom(), range.previousTo());

    Map<LocalDate, PlatformDailyStat> currentByDate = indexByDate(stats.current());
    Map<LocalDate, PlatformDailyStat> previousByDate = indexByDate(stats.previous());

    List<AdminDashboardGmvResponse.GmvDailyPoint> points = new ArrayList<>(range.days());
    long totalGmv = 0L;
    long previousTotalGmv = 0L;
    long totalPlatformFeeRevenue = 0L;

    for (int i = 0; i < range.days(); i++) {
      LocalDate date = range.from().plusDays(i);
      LocalDate previousDate = range.previousFrom().plusDays(i);
      PlatformDailyStat currentRow = currentByDate.get(date);
      PlatformDailyStat previousRow = previousByDate.get(previousDate);

      long gmv =
          currentRow == null ? 0L : AnalyticsReportingSupport.nonNullLong(currentRow.getGmv());
      long prevGmv =
          previousRow == null ? 0L : AnalyticsReportingSupport.nonNullLong(previousRow.getGmv());
      long feeRevenue =
          currentRow == null
              ? 0L
              : AnalyticsReportingSupport.nonNullLong(currentRow.getPlatformFeeRevenue());
      int orders =
          currentRow == null
              ? 0
              : AnalyticsReportingSupport.nonNullInt(currentRow.getTotalOrders());
      int sold =
          currentRow == null
              ? 0
              : AnalyticsReportingSupport.nonNullInt(currentRow.getTicketsSold());
      int refunded =
          currentRow == null
              ? 0
              : AnalyticsReportingSupport.nonNullInt(currentRow.getTicketsRefunded());

      totalGmv += gmv;
      previousTotalGmv += prevGmv;
      totalPlatformFeeRevenue += feeRevenue;

      points.add(
          new AdminDashboardGmvResponse.GmvDailyPoint(
              date, previousDate, gmv, prevGmv, feeRevenue, orders, sold, refunded));
    }

    return new AdminDashboardGmvResponse(
        range.from(),
        range.to(),
        range.previousFrom(),
        range.previousTo(),
        AnalyticsReportingSupport.CURRENCY,
        totalGmv,
        previousTotalGmv,
        totalPlatformFeeRevenue,
        List.copyOf(points));
  }

  @Override
  public AdminDashboardTopEventsResponse getTopEvents(
      LocalDate from, LocalDate to, int limit, String sortBy) {
    if (limit < MIN_TOP_EVENTS_LIMIT || limit > MAX_TOP_EVENTS_LIMIT) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR, "limit must be between 1 and 50");
    }
    String normalizedSortBy = normalizeSortBy(sortBy);
    AnalyticsReportingSupport.DateRange range =
        AnalyticsReportingSupport.resolveDateRange(from, to, clock);

    List<AnalyticsReadQueryService.TopEventAggregate> aggregates =
        queryService.loadTopEvents(range.from(), range.to(), normalizedSortBy, limit);
    if (aggregates.isEmpty()) {
      return new AdminDashboardTopEventsResponse(
          range.from(),
          range.to(),
          normalizedSortBy,
          limit,
          AnalyticsReportingSupport.CURRENCY,
          List.of());
    }

    List<UUID> eventIds =
        aggregates.stream().map(AnalyticsReadQueryService.TopEventAggregate::eventId).toList();
    Map<UUID, Long> platformFees =
        queryService.loadOrderPaidPlatformFees(eventIds, range.from(), range.to());
    Map<UUID, CatalogEventPort.CatalogEventSummary> catalogSummaries =
        catalogEventPort.listEventsByIds(eventIds);

    List<AdminDashboardTopEventsResponse.TopEventItem> items = new ArrayList<>(aggregates.size());
    for (AnalyticsReadQueryService.TopEventAggregate agg : aggregates) {
      CatalogEventPort.CatalogEventSummary summary = catalogSummaries.get(agg.eventId());
      items.add(
          new AdminDashboardTopEventsResponse.TopEventItem(
              agg.eventId().toString(),
              summary != null && summary.organizationId() != null
                  ? summary.organizationId().toString()
                  : null,
              summary != null ? summary.nameVi() : null,
              summary != null ? summary.nameEn() : null,
              agg.grossAmount(),
              agg.netAmount(),
              agg.refundedAmount(),
              agg.ticketsSold(),
              agg.ticketsRefunded(),
              platformFees.getOrDefault(agg.eventId(), 0L)));
    }

    return new AdminDashboardTopEventsResponse(
        range.from(),
        range.to(),
        normalizedSortBy,
        limit,
        AnalyticsReportingSupport.CURRENCY,
        List.copyOf(items));
  }

  private AdminDashboardSummaryResponse.PeriodMetrics aggregateMetrics(
      List<PlatformDailyStat> rows) {
    long gmv = 0L;
    long platformFeeRevenue = 0L;
    int totalOrders = 0;
    int ticketsSold = 0;
    int ticketsRefunded = 0;
    int newOrganizersCount = 0;
    int newEventsCount = 0;

    for (PlatformDailyStat row : rows) {
      gmv += AnalyticsReportingSupport.nonNullLong(row.getGmv());
      platformFeeRevenue += AnalyticsReportingSupport.nonNullLong(row.getPlatformFeeRevenue());
      totalOrders += AnalyticsReportingSupport.nonNullInt(row.getTotalOrders());
      ticketsSold += AnalyticsReportingSupport.nonNullInt(row.getTicketsSold());
      ticketsRefunded += AnalyticsReportingSupport.nonNullInt(row.getTicketsRefunded());
      newOrganizersCount += AnalyticsReportingSupport.nonNullInt(row.getNewOrganizersCount());
      newEventsCount += AnalyticsReportingSupport.nonNullInt(row.getNewEventsCount());
    }

    return new AdminDashboardSummaryResponse.PeriodMetrics(
        gmv,
        platformFeeRevenue,
        totalOrders,
        ticketsSold,
        ticketsRefunded,
        newOrganizersCount,
        newEventsCount);
  }

  private Map<LocalDate, PlatformDailyStat> indexByDate(List<PlatformDailyStat> rows) {
    Map<LocalDate, PlatformDailyStat> map = new LinkedHashMap<>();
    for (PlatformDailyStat row : rows) {
      map.put(row.getReportDate(), row);
    }
    return map;
  }

  private String normalizeSortBy(String sortBy) {
    if (sortBy == null || sortBy.isBlank()) {
      return "gmv";
    }
    String trimmed = sortBy.trim();
    if ("gmv".equalsIgnoreCase(trimmed)) {
      return "gmv";
    }
    if ("ticketsSold".equalsIgnoreCase(trimmed) || "tickets_sold".equalsIgnoreCase(trimmed)) {
      return "ticketsSold";
    }
    throw new BusinessException(ErrorCode.VALIDATION_ERROR, "sortBy must be gmv or ticketsSold");
  }
}
