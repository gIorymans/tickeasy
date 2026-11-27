package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardGmvResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardSummaryResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardTopEventsResponse;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.PlatformDailyStatRepository;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.service.support.AnalyticsReadQueryService;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AdminDashboardServiceImplTest {

  private static final UUID EVENT_A = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_B = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_A = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID CLASS_1 = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-27T10:00:00Z");

  private InMemoryDashboardStore store;
  private FakeCatalogEventPort catalogPort;
  private AdminDashboardServiceImpl service;

  @BeforeEach
  void setUp() {
    store = new InMemoryDashboardStore();
    catalogPort = new FakeCatalogEventPort();
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    AnalyticsReadQueryService queryService =
        new AnalyticsReadQueryService(
            store.salesDailyProxy(),
            noopProxy(SessionCheckinStatRepository.class),
            store.platformDailyProxy(),
            store.factProxy());
    service = new AdminDashboardServiceImpl(queryService, catalogPort, clock);
  }

  @Test
  void getSummaryAggregatesCurrentAndPreviousPeriodWithZeroFallback() {
    store.platformRows.add(
        PlatformDailyStat.builder()
            .reportDate(LocalDate.of(2026, 11, 25))
            .gmv(2_000_000L)
            .platformFeeRevenue(100_000L)
            .totalOrders(2)
            .ticketsSold(4)
            .ticketsRefunded(1)
            .newOrganizersCount(1)
            .newEventsCount(2)
            .build());
    store.platformRows.add(
        PlatformDailyStat.builder()
            .reportDate(LocalDate.of(2026, 11, 27))
            .gmv(1_000_000L)
            .platformFeeRevenue(50_000L)
            .totalOrders(1)
            .ticketsSold(2)
            .ticketsRefunded(0)
            .newOrganizersCount(0)
            .newEventsCount(1)
            .build());
    store.platformRows.add(
        PlatformDailyStat.builder()
            .reportDate(LocalDate.of(2026, 11, 22))
            .gmv(800_000L)
            .platformFeeRevenue(40_000L)
            .totalOrders(1)
            .ticketsSold(2)
            .ticketsRefunded(0)
            .newOrganizersCount(0)
            .newEventsCount(0)
            .build());

    AdminDashboardSummaryResponse summary =
        service.getSummary(LocalDate.of(2026, 11, 25), LocalDate.of(2026, 11, 27));

    assertThat(summary.from()).isEqualTo(LocalDate.of(2026, 11, 25));
    assertThat(summary.to()).isEqualTo(LocalDate.of(2026, 11, 27));
    assertThat(summary.previousFrom()).isEqualTo(LocalDate.of(2026, 11, 22));
    assertThat(summary.previousTo()).isEqualTo(LocalDate.of(2026, 11, 24));
    assertThat(summary.current().gmv()).isEqualTo(3_000_000L);
    assertThat(summary.current().platformFeeRevenue()).isEqualTo(150_000L);
    assertThat(summary.current().totalOrders()).isEqualTo(3);
    assertThat(summary.current().ticketsSold()).isEqualTo(6);
    assertThat(summary.current().ticketsRefunded()).isEqualTo(1);
    assertThat(summary.previous().gmv()).isEqualTo(800_000L);

    AdminDashboardSummaryResponse empty =
        service.getSummary(LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 3));
    assertThat(empty.current().gmv()).isZero();
    assertThat(empty.previous().gmv()).isZero();
  }

  @Test
  void getGmvSeriesFillsMissingDaysWithZero() {
    store.platformRows.add(
        PlatformDailyStat.builder()
            .reportDate(LocalDate.of(2026, 11, 26))
            .gmv(1_500_000L)
            .platformFeeRevenue(75_000L)
            .totalOrders(2)
            .ticketsSold(3)
            .ticketsRefunded(0)
            .build());
    store.platformRows.add(
        PlatformDailyStat.builder()
            .reportDate(LocalDate.of(2026, 11, 23))
            .gmv(600_000L)
            .platformFeeRevenue(30_000L)
            .totalOrders(1)
            .ticketsSold(1)
            .ticketsRefunded(0)
            .build());

    AdminDashboardGmvResponse response =
        service.getGmvSeries(LocalDate.of(2026, 11, 25), LocalDate.of(2026, 11, 27));

    assertThat(response.points()).hasSize(3);
    assertThat(response.points().get(0).date()).isEqualTo(LocalDate.of(2026, 11, 25));
    assertThat(response.points().get(0).previousDate()).isEqualTo(LocalDate.of(2026, 11, 22));
    assertThat(response.points().get(0).gmv()).isZero();
    assertThat(response.points().get(1).gmv()).isEqualTo(1_500_000L);
    assertThat(response.points().get(1).previousGmv()).isEqualTo(600_000L);
    assertThat(response.points().get(2).gmv()).isZero();
    assertThat(response.totalGmv()).isEqualTo(1_500_000L);
    assertThat(response.previousTotalGmv()).isEqualTo(600_000L);
  }

  @Test
  void getTopEventsSortsByGmvOrTicketsSoldAndDegradesGracefullyWhenCatalogUnavailable() {
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_A, CLASS_1, LocalDate.of(2026, 11, 25)))
            .ticketsSold(3)
            .ticketsRefunded(0)
            .grossAmount(6_000_000L)
            .refundedAmount(0L)
            .netAmount(6_000_000L)
            .build());
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_B, CLASS_1, LocalDate.of(2026, 11, 26)))
            .ticketsSold(10)
            .ticketsRefunded(1)
            .grossAmount(3_000_000L)
            .refundedAmount(300_000L)
            .netAmount(2_700_000L)
            .build());
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(
                new EventSalesDaily.Id(
                    UUID.fromString("99999999-9999-4999-8999-999999999999"),
                    CLASS_1,
                    LocalDate.of(2026, 11, 26)))
            .ticketsSold(0)
            .ticketsRefunded(2)
            .grossAmount(0L)
            .refundedAmount(500_000L)
            .netAmount(-500_000L)
            .build());
    store.facts.add(
        SettlementFinancialFact.builder()
            .id(UUID.randomUUID())
            .sourceEventId(UUID.randomUUID())
            .factType(SettlementFinancialFact.Type.ORDER_PAID)
            .eventId(EVENT_A)
            .orgId(ORG_A)
            .sessionId(UUID.randomUUID())
            .orderId(UUID.randomUUID())
            .sessionName("Suat 1")
            .sessionStartAt(FIXED_NOW)
            .platformFeeAmount(300_000L)
            .feeConfigVersion("v1")
            .occurredAt(Instant.parse("2026-11-25T12:00:00Z"))
            .build());

    catalogPort.summaries.put(
        EVENT_A,
        new CatalogEventPort.CatalogEventSummary(
            EVENT_A, ORG_A, "Dem nhac A", "Concert A", "concert-a", "PUBLISHED"));

    AdminDashboardTopEventsResponse byGmv =
        service.getTopEvents(LocalDate.of(2026, 11, 25), LocalDate.of(2026, 11, 27), 10, "gmv");
    assertThat(byGmv.items()).hasSize(2);
    assertThat(byGmv.items().get(0).eventId()).isEqualTo(EVENT_A.toString());
    assertThat(byGmv.items().get(0).eventNameVi()).isEqualTo("Dem nhac A");
    assertThat(byGmv.items().get(0).organizationId()).isEqualTo(ORG_A.toString());
    assertThat(byGmv.items().get(0).platformFeeAmount()).isEqualTo(300_000L);
    assertThat(byGmv.items().get(1).eventId()).isEqualTo(EVENT_B.toString());
    assertThat(byGmv.items().get(1).eventNameVi()).isNull();

    AdminDashboardTopEventsResponse byTickets =
        service.getTopEvents(
            LocalDate.of(2026, 11, 25), LocalDate.of(2026, 11, 27), 1, "ticketsSold");
    assertThat(byTickets.items()).hasSize(1);
    assertThat(byTickets.items().get(0).eventId()).isEqualTo(EVENT_B.toString());
    assertThat(byTickets.items().get(0).ticketsSold()).isEqualTo(10);
  }

  @Test
  void validatesDateRangesLimitAndSortBy() {
    assertThatThrownBy(
            () -> service.getSummary(LocalDate.of(2026, 11, 27), LocalDate.of(2026, 11, 20)))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);

    assertThatThrownBy(
            () -> service.getGmvSeries(LocalDate.of(2025, 1, 1), LocalDate.of(2026, 2, 1)))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);

    assertThatThrownBy(
            () ->
                service.getTopEvents(
                    LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 27), 0, "gmv"))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);

    assertThatThrownBy(
            () ->
                service.getTopEvents(
                    LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 27), 51, "gmv"))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);

    assertThatThrownBy(
            () ->
                service.getTopEvents(
                    LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 27), 10, "invalid"))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);
  }

  @SuppressWarnings("unchecked")
  private static <T> T noopProxy(Class<T> iface) {
    return (T)
        Proxy.newProxyInstance(
            iface.getClassLoader(),
            new Class<?>[] {iface},
            (proxy, method, args) -> {
              throw new UnsupportedOperationException("Unexpected call: " + method.getName());
            });
  }

  private static final class FakeCatalogEventPort implements CatalogEventPort {
    private final Map<UUID, CatalogEventSummary> summaries = new HashMap<>();

    @Override
    public CatalogEventSessions getEventSessions(UUID eventId) {
      throw new UnsupportedOperationException();
    }

    @Override
    public Map<UUID, CatalogEventSummary> listEventsByIds(Collection<UUID> eventIds) {
      Map<UUID, CatalogEventSummary> result = new LinkedHashMap<>();
      for (UUID id : eventIds) {
        if (summaries.containsKey(id)) {
          result.put(id, summaries.get(id));
        }
      }
      return result;
    }
  }

  private static final class InMemoryDashboardStore {
    private final List<PlatformDailyStat> platformRows = new ArrayList<>();
    private final List<EventSalesDaily> salesRows = new ArrayList<>();
    private final List<SettlementFinancialFact> facts = new ArrayList<>();

    private PlatformDailyStatRepository platformDailyProxy() {
      return (PlatformDailyStatRepository)
          Proxy.newProxyInstance(
              PlatformDailyStatRepository.class.getClassLoader(),
              new Class<?>[] {PlatformDailyStatRepository.class},
              (proxy, method, args) -> {
                if ("findByReportDateBetweenOrderByReportDateAsc".equals(method.getName())) {
                  LocalDate from = (LocalDate) args[0];
                  LocalDate to = (LocalDate) args[1];
                  return platformRows.stream()
                      .filter(
                          r -> !r.getReportDate().isBefore(from) && !r.getReportDate().isAfter(to))
                      .sorted(Comparator.comparing(PlatformDailyStat::getReportDate))
                      .toList();
                }
                throw new UnsupportedOperationException("Unexpected call: " + method.getName());
              });
    }

    private EventSalesDailyRepository salesDailyProxy() {
      return (EventSalesDailyRepository)
          Proxy.newProxyInstance(
              EventSalesDailyRepository.class.getClassLoader(),
              new Class<?>[] {EventSalesDailyRepository.class},
              (proxy, method, args) -> {
                if ("aggregateEventSalesBetween".equals(method.getName())) {
                  LocalDate from = (LocalDate) args[0];
                  LocalDate to = (LocalDate) args[1];
                  Map<UUID, long[]> grouped = new LinkedHashMap<>();
                  for (EventSalesDaily row : salesRows) {
                    LocalDate d = row.getId().getSalesDate();
                    if (d.isBefore(from) || d.isAfter(to)) {
                      continue;
                    }
                    long[] acc =
                        grouped.computeIfAbsent(row.getId().getEventId(), ignored -> new long[5]);
                    acc[0] += row.getGrossAmount();
                    acc[1] += row.getRefundedAmount();
                    acc[2] += row.getNetAmount();
                    acc[3] += row.getTicketsSold();
                    acc[4] += row.getTicketsRefunded();
                  }
                  List<Object[]> result = new ArrayList<>();
                  for (Map.Entry<UUID, long[]> entry : grouped.entrySet()) {
                    long[] acc = entry.getValue();
                    result.add(
                        new Object[] {entry.getKey(), acc[0], acc[1], acc[2], acc[3], acc[4]});
                  }
                  return result;
                }
                throw new UnsupportedOperationException("Unexpected call: " + method.getName());
              });
    }

    private SettlementFinancialFactRepository factProxy() {
      return (SettlementFinancialFactRepository)
          Proxy.newProxyInstance(
              SettlementFinancialFactRepository.class.getClassLoader(),
              new Class<?>[] {SettlementFinancialFactRepository.class},
              (proxy, method, args) -> {
                if ("sumPlatformFeeByEventIdsAndFactTypeBetween".equals(method.getName())) {
                  @SuppressWarnings("unchecked")
                  Collection<UUID> eventIds = (Collection<UUID>) args[0];
                  SettlementFinancialFact.Type type = (SettlementFinancialFact.Type) args[1];
                  Instant fromInclusive = (Instant) args[2];
                  Instant toExclusive = (Instant) args[3];
                  Map<UUID, Long> sums = new LinkedHashMap<>();
                  for (SettlementFinancialFact fact : facts) {
                    if (fact.getFactType() == type
                        && eventIds.contains(fact.getEventId())
                        && !fact.getOccurredAt().isBefore(fromInclusive)
                        && fact.getOccurredAt().isBefore(toExclusive)) {
                      sums.merge(fact.getEventId(), fact.getPlatformFeeAmount(), Long::sum);
                    }
                  }
                  List<Object[]> rows = new ArrayList<>();
                  for (Map.Entry<UUID, Long> entry : sums.entrySet()) {
                    rows.add(new Object[] {entry.getKey(), entry.getValue()});
                  }
                  return rows;
                }
                throw new UnsupportedOperationException("Unexpected call: " + method.getName());
              });
    }
  }
}
