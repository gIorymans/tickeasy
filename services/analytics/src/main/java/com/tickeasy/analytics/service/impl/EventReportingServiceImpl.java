package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.model.dto.reporting.EventCheckinStatsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventOverviewReportResponse;
import com.tickeasy.analytics.model.dto.reporting.EventSalesDailyResponse;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import com.tickeasy.analytics.security.EventReportingAccessGuard;
import com.tickeasy.analytics.service.EventReportingService;
import com.tickeasy.analytics.service.support.AnalyticsReadQueryService;
import com.tickeasy.analytics.service.support.AnalyticsReportingSupport;
import com.tickeasy.common.enums.UserRole;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class EventReportingServiceImpl implements EventReportingService {

  private static final Set<UserRole> REPORTING_ROLES =
      Set.of(UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER);
  private static final Set<UserRole> CHECKIN_STATS_ROLES =
      Set.of(UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF);

  private final EventReportingAccessGuard accessGuard;
  private final AnalyticsReadQueryService queryService;
  private final Clock clock;

  @Override
  public EventOverviewReportResponse getOverview(UUID organizationId, UUID actorId, UUID eventId) {
    CatalogEventPort.CatalogEventSessions catalogSessions =
        accessGuard.requireEventAccess(organizationId, actorId, eventId, REPORTING_ROLES);
    AnalyticsReadQueryService.EventOverviewReadData data =
        queryService.loadEventOverviewData(eventId);

    Instant now = Instant.now(clock);
    LocalDate today = LocalDate.ofInstant(now, ZoneOffset.UTC);

    Map<UUID, TicketClassTotals> classTotals = new LinkedHashMap<>();
    List<EventOverviewReportResponse.DailySaleItem> dailySales =
        new ArrayList<>(data.salesRows().size());
    int totalTicketsSold = 0;
    int totalTicketsRefunded = 0;
    long grossAmount = 0L;
    long refundedAmount = 0L;
    long netAmount = 0L;
    LocalDate salesFrom = null;
    LocalDate salesThrough = null;
    Instant latestUpdate = null;

    for (EventSalesDaily row : data.salesRows()) {
      UUID ticketClassId = row.getId().getTicketClassId();
      LocalDate salesDate = row.getId().getSalesDate();
      int sold = AnalyticsReportingSupport.nonNullInt(row.getTicketsSold());
      int refunded = AnalyticsReportingSupport.nonNullInt(row.getTicketsRefunded());
      long gross = AnalyticsReportingSupport.nonNullLong(row.getGrossAmount());
      long refundedMoney = AnalyticsReportingSupport.nonNullLong(row.getRefundedAmount());
      long net = AnalyticsReportingSupport.nonNullLong(row.getNetAmount());

      totalTicketsSold += sold;
      totalTicketsRefunded += refunded;
      grossAmount += gross;
      refundedAmount += refundedMoney;
      netAmount += net;

      if (salesFrom == null || salesDate.isBefore(salesFrom)) {
        salesFrom = salesDate;
      }
      if (salesThrough == null || salesDate.isAfter(salesThrough)) {
        salesThrough = salesDate;
      }
      if (row.getUpdatedAt() != null
          && (latestUpdate == null || row.getUpdatedAt().isAfter(latestUpdate))) {
        latestUpdate = row.getUpdatedAt();
      }

      classTotals
          .computeIfAbsent(ticketClassId, ignored -> new TicketClassTotals())
          .add(row.getTicketClassName(), sold, refunded, gross, refundedMoney, net);

      dailySales.add(
          new EventOverviewReportResponse.DailySaleItem(
              ticketClassId.toString(),
              row.getTicketClassName(),
              salesDate,
              sold,
              refunded,
              gross,
              refundedMoney,
              net));
    }

    List<EventOverviewReportResponse.TicketClassBreakdown> ticketClasses =
        classTotals.entrySet().stream()
            .map(
                entry ->
                    new EventOverviewReportResponse.TicketClassBreakdown(
                        entry.getKey().toString(),
                        entry.getValue().ticketClassName,
                        entry.getValue().ticketsSold,
                        entry.getValue().ticketsRefunded,
                        entry.getValue().grossAmount,
                        entry.getValue().refundedAmount,
                        entry.getValue().netAmount))
            .sorted(
                Comparator.comparing(
                        EventOverviewReportResponse.TicketClassBreakdown::ticketClassName,
                        Comparator.nullsLast(String::compareToIgnoreCase))
                    .thenComparing(EventOverviewReportResponse.TicketClassBreakdown::ticketClassId))
            .toList();

    List<EventOverviewReportResponse.SessionCheckinItem> sessionItems =
        mergeSessionCheckinStats(catalogSessions.sessions(), data.checkinStats());

    int totalIssuedTickets = 0;
    int totalCheckedInTickets = 0;
    for (EventOverviewReportResponse.SessionCheckinItem session : sessionItems) {
      totalIssuedTickets += session.totalTickets();
      totalCheckedInTickets += session.checkedInTickets();
      if (session.updatedAt() != null
          && (latestUpdate == null || session.updatedAt().isAfter(latestUpdate))) {
        latestUpdate = session.updatedAt();
      }
    }

    return new EventOverviewReportResponse(
        eventId.toString(),
        AnalyticsReportingSupport.CURRENCY,
        salesFrom != null ? salesFrom : today,
        salesThrough != null ? salesThrough : today,
        latestUpdate != null ? latestUpdate : now,
        now,
        new EventOverviewReportResponse.Summary(
            totalTicketsSold,
            totalTicketsRefunded,
            grossAmount,
            refundedAmount,
            netAmount,
            totalIssuedTickets,
            totalCheckedInTickets,
            AnalyticsReportingSupport.calculateCheckinRatePercent(
                totalCheckedInTickets, totalIssuedTickets)),
        ticketClasses,
        dailySales,
        sessionItems);
  }

  @Override
  public EventSalesDailyResponse getSalesDaily(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      LocalDate from,
      LocalDate to,
      String ticketClassIdRaw) {
    AnalyticsReportingSupport.DateRange range =
        AnalyticsReportingSupport.resolveDateRange(from, to, clock);
    UUID ticketClassId =
        AnalyticsReportingSupport.parseOptionalUuid(ticketClassIdRaw, "ticketClassId");
    accessGuard.requireEventAccess(organizationId, actorId, eventId, REPORTING_ROLES);

    List<EventSalesDaily> rows =
        queryService.loadEventSalesDaily(eventId, range.from(), range.to(), ticketClassId);

    int totalSold = 0;
    int totalRefunded = 0;
    long totalGross = 0L;
    long totalRefundedAmount = 0L;
    long totalNet = 0L;
    List<EventOverviewReportResponse.DailySaleItem> items = new ArrayList<>(rows.size());

    for (EventSalesDaily row : rows) {
      int sold = AnalyticsReportingSupport.nonNullInt(row.getTicketsSold());
      int refunded = AnalyticsReportingSupport.nonNullInt(row.getTicketsRefunded());
      long gross = AnalyticsReportingSupport.nonNullLong(row.getGrossAmount());
      long refundedMoney = AnalyticsReportingSupport.nonNullLong(row.getRefundedAmount());
      long net = AnalyticsReportingSupport.nonNullLong(row.getNetAmount());

      totalSold += sold;
      totalRefunded += refunded;
      totalGross += gross;
      totalRefundedAmount += refundedMoney;
      totalNet += net;

      items.add(
          new EventOverviewReportResponse.DailySaleItem(
              row.getId().getTicketClassId().toString(),
              row.getTicketClassName(),
              row.getId().getSalesDate(),
              sold,
              refunded,
              gross,
              refundedMoney,
              net));
    }

    return new EventSalesDailyResponse(
        eventId.toString(),
        range.from(),
        range.to(),
        AnalyticsReportingSupport.CURRENCY,
        totalSold,
        totalRefunded,
        totalGross,
        totalRefundedAmount,
        totalNet,
        List.copyOf(items));
  }

  @Override
  public EventCheckinStatsResponse getCheckinStats(
      UUID organizationId, UUID actorId, UUID eventId) {
    CatalogEventPort.CatalogEventSessions catalogSessions =
        accessGuard.requireEventAccess(organizationId, actorId, eventId, CHECKIN_STATS_ROLES);
    List<SessionCheckinStat> stats = queryService.loadSessionCheckinStats(eventId);
    List<EventOverviewReportResponse.SessionCheckinItem> sessionItems =
        mergeSessionCheckinStats(catalogSessions.sessions(), stats);

    int totalTickets = 0;
    int checkedInTickets = 0;
    for (EventOverviewReportResponse.SessionCheckinItem item : sessionItems) {
      totalTickets += item.totalTickets();
      checkedInTickets += item.checkedInTickets();
    }

    return new EventCheckinStatsResponse(
        eventId.toString(),
        totalTickets,
        checkedInTickets,
        AnalyticsReportingSupport.calculateCheckinRatePercent(checkedInTickets, totalTickets),
        sessionItems);
  }

  private List<EventOverviewReportResponse.SessionCheckinItem> mergeSessionCheckinStats(
      List<CatalogEventPort.CatalogSessionInfo> catalogSessions, List<SessionCheckinStat> stats) {
    Map<UUID, SessionCheckinStat> statsBySession = new LinkedHashMap<>();
    for (SessionCheckinStat stat : stats) {
      statsBySession.put(stat.getSessionId(), stat);
    }

    List<EventOverviewReportResponse.SessionCheckinItem> items =
        new ArrayList<>(catalogSessions.size());
    for (CatalogEventPort.CatalogSessionInfo session : catalogSessions) {
      SessionCheckinStat stat = statsBySession.remove(session.sessionId());
      int totalTickets =
          stat == null ? 0 : AnalyticsReportingSupport.nonNullInt(stat.getTotalTickets());
      int checkedInTickets =
          stat == null ? 0 : AnalyticsReportingSupport.nonNullInt(stat.getCheckedInTickets());
      items.add(
          new EventOverviewReportResponse.SessionCheckinItem(
              session.sessionId().toString(),
              session.sessionNo(),
              session.status(),
              session.startsAt(),
              session.endsAt(),
              session.checkinOpensAt(),
              session.checkinClosesAt(),
              totalTickets,
              checkedInTickets,
              AnalyticsReportingSupport.calculateCheckinRatePercent(checkedInTickets, totalTickets),
              stat != null ? stat.getUpdatedAt() : null));
    }

    for (SessionCheckinStat orphanStat : statsBySession.values()) {
      int totalTickets = AnalyticsReportingSupport.nonNullInt(orphanStat.getTotalTickets());
      int checkedInTickets = AnalyticsReportingSupport.nonNullInt(orphanStat.getCheckedInTickets());
      items.add(
          new EventOverviewReportResponse.SessionCheckinItem(
              orphanStat.getSessionId().toString(),
              0,
              null,
              null,
              null,
              null,
              null,
              totalTickets,
              checkedInTickets,
              AnalyticsReportingSupport.calculateCheckinRatePercent(checkedInTickets, totalTickets),
              orphanStat.getUpdatedAt()));
    }
    return List.copyOf(items);
  }

  private static final class TicketClassTotals {
    private String ticketClassName;
    private int ticketsSold;
    private int ticketsRefunded;
    private long grossAmount;
    private long refundedAmount;
    private long netAmount;

    private void add(
        String name, int sold, int refunded, long gross, long refundedMoney, long net) {
      if (name != null && !name.isBlank()) {
        this.ticketClassName = Objects.requireNonNullElse(name, this.ticketClassName);
      }
      this.ticketsSold += sold;
      this.ticketsRefunded += refunded;
      this.grossAmount += gross;
      this.refundedAmount += refundedMoney;
      this.netAmount += net;
    }
  }
}
