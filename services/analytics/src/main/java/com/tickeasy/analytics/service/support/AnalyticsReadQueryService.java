package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.PlatformDailyStatRepository;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AnalyticsReadQueryService {

  private final EventSalesDailyRepository eventSalesDailyRepository;
  private final SessionCheckinStatRepository sessionCheckinStatRepository;
  private final PlatformDailyStatRepository platformDailyStatRepository;
  private final SettlementFinancialFactRepository financialFactRepository;

  @Transactional(readOnly = true)
  public EventOverviewReadData loadEventOverviewData(UUID eventId) {
    List<EventSalesDaily> salesRows =
        eventSalesDailyRepository.findByIdEventIdOrderByIdSalesDateAscIdTicketClassIdAsc(eventId);
    List<SessionCheckinStat> checkinStats = sessionCheckinStatRepository.findByEventId(eventId);
    return new EventOverviewReadData(salesRows, checkinStats);
  }

  @Transactional(readOnly = true)
  public List<EventSalesDaily> loadEventSalesDaily(
      UUID eventId, LocalDate from, LocalDate to, UUID ticketClassId) {
    if (ticketClassId != null) {
      return eventSalesDailyRepository
          .findByIdEventIdAndIdTicketClassIdAndIdSalesDateBetweenOrderByIdSalesDateAsc(
              eventId, ticketClassId, from, to);
    }
    return eventSalesDailyRepository
        .findByIdEventIdAndIdSalesDateBetweenOrderByIdSalesDateAscIdTicketClassIdAsc(
            eventId, from, to);
  }

  @Transactional(readOnly = true)
  public List<SessionCheckinStat> loadSessionCheckinStats(UUID eventId) {
    return sessionCheckinStatRepository.findByEventId(eventId);
  }

  @Transactional(readOnly = true)
  public DashboardPeriodStats loadDashboardPeriodStats(
      LocalDate from, LocalDate to, LocalDate previousFrom, LocalDate previousTo) {
    List<PlatformDailyStat> current =
        platformDailyStatRepository.findByReportDateBetweenOrderByReportDateAsc(from, to);
    List<PlatformDailyStat> previous =
        platformDailyStatRepository.findByReportDateBetweenOrderByReportDateAsc(
            previousFrom, previousTo);
    return new DashboardPeriodStats(current, previous);
  }

  @Transactional(readOnly = true)
  public List<TopEventAggregate> loadTopEvents(
      LocalDate from, LocalDate to, String sortBy, int limit) {
    List<Object[]> rows = eventSalesDailyRepository.aggregateEventSalesBetween(from, to);
    Comparator<TopEventAggregate> comparator =
        "ticketsSold".equals(sortBy)
            ? Comparator.comparingInt(TopEventAggregate::ticketsSold)
                .reversed()
                .thenComparing(Comparator.comparingLong(TopEventAggregate::grossAmount).reversed())
                .thenComparing(TopEventAggregate::eventId)
            : Comparator.comparingLong(TopEventAggregate::grossAmount)
                .reversed()
                .thenComparing(Comparator.comparingInt(TopEventAggregate::ticketsSold).reversed())
                .thenComparing(TopEventAggregate::eventId);

    return rows.stream()
        .map(
            row ->
                new TopEventAggregate(
                    (UUID) row[0],
                    ((Number) row[1]).longValue(),
                    ((Number) row[2]).longValue(),
                    ((Number) row[3]).longValue(),
                    ((Number) row[4]).intValue(),
                    ((Number) row[5]).intValue()))
        .filter(agg -> agg.grossAmount() > 0L || agg.ticketsSold() > 0)
        .sorted(comparator)
        .limit(limit)
        .toList();
  }

  @Transactional(readOnly = true)
  public Map<UUID, Long> loadOrderPaidPlatformFees(
      Collection<UUID> eventIds, LocalDate from, LocalDate to) {
    if (eventIds == null || eventIds.isEmpty()) {
      return Map.of();
    }
    Instant fromInclusive = from.atStartOfDay(ZoneOffset.UTC).toInstant();
    Instant toExclusive = to.plusDays(1L).atStartOfDay(ZoneOffset.UTC).toInstant();
    List<Object[]> rows =
        financialFactRepository.sumPlatformFeeByEventIdsAndFactTypeBetween(
            eventIds, SettlementFinancialFact.Type.ORDER_PAID, fromInclusive, toExclusive);
    Map<UUID, Long> result = new LinkedHashMap<>();
    for (Object[] row : rows) {
      result.put((UUID) row[0], ((Number) row[1]).longValue());
    }
    return Map.copyOf(result);
  }

  public record EventOverviewReadData(
      List<EventSalesDaily> salesRows, List<SessionCheckinStat> checkinStats) {}

  public record DashboardPeriodStats(
      List<PlatformDailyStat> current, List<PlatformDailyStat> previous) {}

  public record TopEventAggregate(
      UUID eventId,
      long grossAmount,
      long refundedAmount,
      long netAmount,
      int ticketsSold,
      int ticketsRefunded) {}
}
