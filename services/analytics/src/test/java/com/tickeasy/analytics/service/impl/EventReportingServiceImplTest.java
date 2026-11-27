package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.OrganizationAccessPort;
import com.tickeasy.analytics.model.dto.reporting.EventCheckinStatsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventOverviewReportResponse;
import com.tickeasy.analytics.model.dto.reporting.EventSalesDailyResponse;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.PlatformDailyStatRepository;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.security.EventReportingAccessGuard;
import com.tickeasy.analytics.service.support.AnalyticsReadQueryService;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class EventReportingServiceImplTest {

  private static final UUID ORG_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OTHER_ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ACTOR_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID EVENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID OTHER_EVENT_ID =
      UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID SESSION_1 = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID SESSION_2 = UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final UUID CLASS_VIP = UUID.fromString("88888888-8888-4888-8888-888888888888");
  private static final UUID CLASS_GA = UUID.fromString("99999999-9999-4999-8999-999999999999");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-27T10:00:00Z");

  private FakeOrganizationAccessPort accessPort;
  private FakeCatalogEventPort catalogPort;
  private InMemoryReportingStore store;
  private EventReportingServiceImpl service;

  @BeforeEach
  void setUp() {
    accessPort = new FakeOrganizationAccessPort();
    catalogPort = new FakeCatalogEventPort();
    store = new InMemoryReportingStore();
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    AnalyticsReadQueryService queryService =
        new AnalyticsReadQueryService(
            store.salesDailyProxy(),
            store.checkinProxy(),
            noopProxy(PlatformDailyStatRepository.class),
            noopProxy(SettlementFinancialFactRepository.class));
    EventReportingAccessGuard accessGuard = new EventReportingAccessGuard(accessPort, catalogPort);
    service = new EventReportingServiceImpl(accessGuard, queryService, clock);

    accessPort.accessByKey.put(
        key(ORG_ID, ACTOR_ID),
        new OrganizationAccessPort.OrganizationAccess(UserRole.ORG_MANAGER, Set.of()));
    catalogPort.sessionsByEvent.put(
        EVENT_ID,
        new CatalogEventPort.CatalogEventSessions(
            EVENT_ID,
            ORG_ID,
            List.of(
                new CatalogEventPort.CatalogSessionInfo(
                    SESSION_1,
                    1,
                    "SCHEDULED",
                    Instant.parse("2026-12-24T12:00:00Z"),
                    Instant.parse("2026-12-24T15:00:00Z"),
                    Instant.parse("2026-12-24T10:00:00Z"),
                    Instant.parse("2026-12-24T15:00:00Z")),
                new CatalogEventPort.CatalogSessionInfo(
                    SESSION_2,
                    2,
                    "SCHEDULED",
                    Instant.parse("2026-12-25T12:00:00Z"),
                    Instant.parse("2026-12-25T15:00:00Z"),
                    Instant.parse("2026-12-25T10:00:00Z"),
                    Instant.parse("2026-12-25T15:00:00Z")))));
  }

  @Test
  void getOverviewAggregatesSalesAndSessionCheckinStats() {
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_ID, CLASS_VIP, LocalDate.of(2026, 11, 20)))
            .ticketClassName("VIP")
            .ticketsSold(4)
            .ticketsRefunded(1)
            .grossAmount(4_000_000L)
            .refundedAmount(700_000L)
            .netAmount(3_300_000L)
            .currency("VND")
            .updatedAt(Instant.parse("2026-11-20T11:00:00Z"))
            .build());
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_ID, CLASS_GA, LocalDate.of(2026, 11, 21)))
            .ticketClassName("GA")
            .ticketsSold(10)
            .ticketsRefunded(0)
            .grossAmount(5_000_000L)
            .refundedAmount(0L)
            .netAmount(5_000_000L)
            .currency("VND")
            .updatedAt(Instant.parse("2026-11-21T12:00:00Z"))
            .build());
    store.checkinRows.add(
        SessionCheckinStat.builder()
            .sessionId(SESSION_1)
            .eventId(EVENT_ID)
            .totalTickets(13)
            .checkedInTickets(5)
            .updatedAt(Instant.parse("2026-11-27T09:00:00Z"))
            .build());

    EventOverviewReportResponse overview = service.getOverview(ORG_ID, ACTOR_ID, EVENT_ID);

    assertThat(overview.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(overview.salesFrom()).isEqualTo(LocalDate.of(2026, 11, 20));
    assertThat(overview.salesThrough()).isEqualTo(LocalDate.of(2026, 11, 21));
    assertThat(overview.summary().totalTicketsSold()).isEqualTo(14);
    assertThat(overview.summary().totalTicketsRefunded()).isEqualTo(1);
    assertThat(overview.summary().grossAmount()).isEqualTo(9_000_000L);
    assertThat(overview.summary().refundedAmount()).isEqualTo(700_000L);
    assertThat(overview.summary().netAmount()).isEqualTo(8_300_000L);
    assertThat(overview.summary().totalIssuedTickets()).isEqualTo(13);
    assertThat(overview.summary().totalCheckedInTickets()).isEqualTo(5);
    assertThat(overview.summary().checkinRatePercent()).isEqualTo(38.46d);
    assertThat(overview.ticketClasses()).hasSize(2);
    assertThat(overview.sessions()).hasSize(2);
    assertThat(overview.sessions().get(1).totalTickets()).isZero();
    assertThat(overview.sessions().get(1).checkinRatePercent()).isZero();
  }

  @Test
  void getSalesDailyFiltersDateRangeAndTicketClassAndHandlesEmptyResult() {
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_ID, CLASS_VIP, LocalDate.of(2026, 11, 15)))
            .ticketClassName("VIP")
            .ticketsSold(2)
            .ticketsRefunded(0)
            .grossAmount(2_000_000L)
            .refundedAmount(0L)
            .netAmount(2_000_000L)
            .build());
    store.salesRows.add(
        EventSalesDaily.builder()
            .id(new EventSalesDaily.Id(EVENT_ID, CLASS_GA, LocalDate.of(2026, 11, 15)))
            .ticketClassName("GA")
            .ticketsSold(5)
            .ticketsRefunded(1)
            .grossAmount(2_500_000L)
            .refundedAmount(350_000L)
            .netAmount(2_150_000L)
            .build());

    EventSalesDailyResponse filtered =
        service.getSalesDaily(
            ORG_ID,
            ACTOR_ID,
            EVENT_ID,
            LocalDate.of(2026, 11, 10),
            LocalDate.of(2026, 11, 20),
            CLASS_VIP.toString());
    assertThat(filtered.items()).hasSize(1);
    assertThat(filtered.totalTicketsSold()).isEqualTo(2);
    assertThat(filtered.totalNetAmount()).isEqualTo(2_000_000L);

    EventSalesDailyResponse emptyRange =
        service.getSalesDaily(
            ORG_ID, ACTOR_ID, EVENT_ID, LocalDate.of(2026, 10, 1), LocalDate.of(2026, 10, 5), null);
    assertThat(emptyRange.items()).isEmpty();
    assertThat(emptyRange.totalTicketsSold()).isZero();
    assertThat(emptyRange.totalGrossAmount()).isZero();
  }

  @Test
  void getCheckinStatsAllowsCheckinStaffAndDeniesOverviewOrSalesDaily() {
    accessPort.accessByKey.put(
        key(ORG_ID, ACTOR_ID),
        new OrganizationAccessPort.OrganizationAccess(UserRole.CHECKIN_STAFF, Set.of(EVENT_ID)));

    EventCheckinStatsResponse stats = service.getCheckinStats(ORG_ID, ACTOR_ID, EVENT_ID);
    assertThat(stats.totalTickets()).isZero();
    assertThat(stats.checkinRatePercent()).isZero();
    assertThat(stats.sessions()).hasSize(2);

    assertThatThrownBy(() -> service.getOverview(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(ForbiddenException.class);
    assertThatThrownBy(
            () ->
                service.getSalesDaily(
                    ORG_ID,
                    ACTOR_ID,
                    EVENT_ID,
                    LocalDate.of(2026, 11, 1),
                    LocalDate.of(2026, 11, 27),
                    null))
        .isInstanceOf(ForbiddenException.class);
  }

  @Test
  void enforcesAssignedEventAndCrossOrgIdorAndInputValidation() {
    accessPort.accessByKey.put(
        key(ORG_ID, ACTOR_ID),
        new OrganizationAccessPort.OrganizationAccess(
            UserRole.EVENT_MANAGER, Set.of(OTHER_EVENT_ID)));
    assertThatThrownBy(() -> service.getOverview(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(ForbiddenException.class);

    accessPort.accessByKey.put(
        key(ORG_ID, ACTOR_ID),
        new OrganizationAccessPort.OrganizationAccess(UserRole.ORG_MANAGER, Set.of()));
    catalogPort.sessionsByEvent.put(
        EVENT_ID, new CatalogEventPort.CatalogEventSessions(EVENT_ID, OTHER_ORG_ID, List.of()));
    assertThatThrownBy(() -> service.getOverview(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(ForbiddenException.class);

    catalogPort.sessionsByEvent.remove(EVENT_ID);
    assertThatThrownBy(() -> service.getOverview(ORG_ID, ACTOR_ID, EVENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.CATALOG_EVENT_NOT_FOUND);

    assertThatThrownBy(
            () ->
                service.getSalesDaily(
                    ORG_ID,
                    ACTOR_ID,
                    EVENT_ID,
                    LocalDate.of(2026, 11, 20),
                    LocalDate.of(2026, 11, 10),
                    null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);

    assertThatThrownBy(
            () ->
                service.getSalesDaily(
                    ORG_ID,
                    ACTOR_ID,
                    EVENT_ID,
                    LocalDate.of(2026, 11, 1),
                    LocalDate.of(2026, 11, 10),
                    "bad-uuid"))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.VALIDATION_ERROR);
  }

  private static String key(UUID orgId, UUID actorId) {
    return orgId + ":" + actorId;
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

  private static final class FakeOrganizationAccessPort implements OrganizationAccessPort {
    private final Map<String, OrganizationAccess> accessByKey = new HashMap<>();

    @Override
    public OrganizationAccess resolveAccess(UUID organizationId, UUID accountId) {
      OrganizationAccess access = accessByKey.get(key(organizationId, accountId));
      if (access == null) {
        throw new ForbiddenException();
      }
      return access;
    }
  }

  private static final class FakeCatalogEventPort implements CatalogEventPort {
    private final Map<UUID, CatalogEventSessions> sessionsByEvent = new HashMap<>();

    @Override
    public CatalogEventSessions getEventSessions(UUID eventId) {
      CatalogEventSessions found = sessionsByEvent.get(eventId);
      if (found == null) {
        throw new BusinessException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
      }
      return found;
    }

    @Override
    public Map<UUID, CatalogEventSummary> listEventsByIds(Collection<UUID> eventIds) {
      return Map.of();
    }
  }

  private static final class InMemoryReportingStore {
    private final List<EventSalesDaily> salesRows = new ArrayList<>();
    private final List<SessionCheckinStat> checkinRows = new ArrayList<>();

    private EventSalesDailyRepository salesDailyProxy() {
      return (EventSalesDailyRepository)
          Proxy.newProxyInstance(
              EventSalesDailyRepository.class.getClassLoader(),
              new Class<?>[] {EventSalesDailyRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "findByIdEventIdOrderByIdSalesDateAscIdTicketClassIdAsc" -> {
                      UUID eventId = (UUID) args[0];
                      yield salesRows.stream()
                          .filter(r -> r.getId().getEventId().equals(eventId))
                          .sorted(
                              Comparator.comparing((EventSalesDaily r) -> r.getId().getSalesDate())
                                  .thenComparing(r -> r.getId().getTicketClassId()))
                          .toList();
                    }
                    case "findByIdEventIdAndIdSalesDateBetweenOrderByIdSalesDateAscIdTicketClassIdAsc" -> {
                      UUID eventId = (UUID) args[0];
                      LocalDate from = (LocalDate) args[1];
                      LocalDate to = (LocalDate) args[2];
                      yield salesRows.stream()
                          .filter(r -> r.getId().getEventId().equals(eventId))
                          .filter(
                              r ->
                                  !r.getId().getSalesDate().isBefore(from)
                                      && !r.getId().getSalesDate().isAfter(to))
                          .sorted(
                              Comparator.comparing((EventSalesDaily r) -> r.getId().getSalesDate())
                                  .thenComparing(r -> r.getId().getTicketClassId()))
                          .toList();
                    }
                    case "findByIdEventIdAndIdTicketClassIdAndIdSalesDateBetweenOrderByIdSalesDateAsc" -> {
                      UUID eventId = (UUID) args[0];
                      UUID ticketClassId = (UUID) args[1];
                      LocalDate from = (LocalDate) args[2];
                      LocalDate to = (LocalDate) args[3];
                      yield salesRows.stream()
                          .filter(
                              r ->
                                  r.getId().getEventId().equals(eventId)
                                      && r.getId().getTicketClassId().equals(ticketClassId)
                                      && !r.getId().getSalesDate().isBefore(from)
                                      && !r.getId().getSalesDate().isAfter(to))
                          .sorted(Comparator.comparing(r -> r.getId().getSalesDate()))
                          .toList();
                    }
                    default ->
                        throw new UnsupportedOperationException(
                            "Unexpected call: " + method.getName());
                  });
    }

    private SessionCheckinStatRepository checkinProxy() {
      return (SessionCheckinStatRepository)
          Proxy.newProxyInstance(
              SessionCheckinStatRepository.class.getClassLoader(),
              new Class<?>[] {SessionCheckinStatRepository.class},
              (proxy, method, args) -> {
                if ("findByEventId".equals(method.getName())) {
                  UUID eventId = (UUID) args[0];
                  return checkinRows.stream().filter(r -> r.getEventId().equals(eventId)).toList();
                }
                throw new UnsupportedOperationException("Unexpected call: " + method.getName());
              });
    }
  }
}
