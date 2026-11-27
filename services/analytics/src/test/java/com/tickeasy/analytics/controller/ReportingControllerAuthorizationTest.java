package com.tickeasy.analytics.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardGmvResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardSummaryResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardTopEventsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventCheckinStatsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventOverviewReportResponse;
import com.tickeasy.analytics.model.dto.reporting.EventSalesDailyResponse;
import com.tickeasy.analytics.service.AdminDashboardService;
import com.tickeasy.analytics.service.EventReportingService;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ForbiddenException;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class ReportingControllerAuthorizationTest {

  private static final UUID USER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID EVENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final LocalDate FROM = LocalDate.of(2026, 11, 1);
  private static final LocalDate TO = LocalDate.of(2026, 11, 27);

  private StubAdminDashboardService adminService;
  private StubEventReportingService reportingService;
  private AdminDashboardController adminController;
  private EventReportingController reportingController;

  @BeforeEach
  void setUp() {
    RequireRoleAspect requireRoleAspect = new RequireRoleAspect();
    adminService = new StubAdminDashboardService();
    reportingService = new StubEventReportingService();

    AspectJProxyFactory adminProxyFactory =
        new AspectJProxyFactory(new AdminDashboardController(adminService));
    adminProxyFactory.setProxyTargetClass(true);
    adminProxyFactory.addAspect(requireRoleAspect);
    adminController = adminProxyFactory.getProxy();

    AspectJProxyFactory reportingProxyFactory =
        new AspectJProxyFactory(new EventReportingController(reportingService));
    reportingProxyFactory.setProxyTargetClass(true);
    reportingProxyFactory.addAspect(requireRoleAspect);
    reportingController = reportingProxyFactory.getProxy();
  }

  @AfterEach
  void tearDown() {
    UserContextHolder.clear();
  }

  @Test
  void adminDashboardRejectsNonPlatformAdminRolesBeforeInvokingService() {
    for (UserRole nonAdminRole : List.of(UserRole.ROLE_USER, UserRole.ORG_MANAGER)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(nonAdminRole.name()), ORG_ID));

      assertThatThrownBy(() -> adminController.getSummary(FROM, TO))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> adminController.getGmv(FROM, TO))
          .isInstanceOf(ForbiddenException.class);
      assertThatThrownBy(() -> adminController.getTopEvents(FROM, TO, 10, "gmv"))
          .isInstanceOf(ForbiddenException.class);
    }

    assertThat(adminService.calls.get()).isZero();
  }

  @Test
  void adminDashboardAllowsPlatformAdmin() {
    UserContextHolder.set(new UserContext(USER_ID, List.of(UserRole.PLATFORM_ADMIN.name())));

    ResponseEntity<ApiResponse<AdminDashboardSummaryResponse>> summary =
        adminController.getSummary(FROM, TO);
    ResponseEntity<ApiResponse<AdminDashboardGmvResponse>> gmv = adminController.getGmv(FROM, TO);
    ResponseEntity<ApiResponse<AdminDashboardTopEventsResponse>> topEvents =
        adminController.getTopEvents(FROM, TO, 10, "gmv");

    assertThat(summary.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(gmv.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(topEvents.getStatusCode()).isEqualTo(HttpStatus.OK);
    assertThat(adminService.calls.get()).isEqualTo(3);
  }

  @Test
  void eventReportingEnforcesMethodRolesThroughAspect() {
    UserContextHolder.set(new UserContext(USER_ID, List.of(UserRole.ROLE_USER.name()), ORG_ID));
    assertThatThrownBy(() -> reportingController.getOverview(EVENT_ID.toString()))
        .isInstanceOf(ForbiddenException.class);
    assertThatThrownBy(() -> reportingController.getSalesDaily(EVENT_ID.toString(), FROM, TO, null))
        .isInstanceOf(ForbiddenException.class);
    assertThatThrownBy(() -> reportingController.getCheckinStats(EVENT_ID.toString()))
        .isInstanceOf(ForbiddenException.class);
    assertThat(reportingService.calls.get()).isZero();

    UserContextHolder.set(new UserContext(USER_ID, List.of(UserRole.CHECKIN_STAFF.name()), ORG_ID));
    assertThatThrownBy(() -> reportingController.getOverview(EVENT_ID.toString()))
        .isInstanceOf(ForbiddenException.class);
    assertThatThrownBy(() -> reportingController.getSalesDaily(EVENT_ID.toString(), FROM, TO, null))
        .isInstanceOf(ForbiddenException.class);
    assertThat(reportingController.getCheckinStats(EVENT_ID.toString()).getStatusCode())
        .isEqualTo(HttpStatus.OK);
    assertThat(reportingService.calls.get()).isEqualTo(1);

    for (UserRole managerRole : List.of(UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER)) {
      UserContextHolder.set(new UserContext(USER_ID, List.of(managerRole.name()), ORG_ID));
      assertThat(reportingController.getOverview(EVENT_ID.toString()).getStatusCode())
          .isEqualTo(HttpStatus.OK);
      assertThat(
              reportingController
                  .getSalesDaily(EVENT_ID.toString(), FROM, TO, null)
                  .getStatusCode())
          .isEqualTo(HttpStatus.OK);
      assertThat(reportingController.getCheckinStats(EVENT_ID.toString()).getStatusCode())
          .isEqualTo(HttpStatus.OK);
    }
    assertThat(reportingService.calls.get()).isEqualTo(7);
  }

  private static final class StubAdminDashboardService implements AdminDashboardService {
    private final AtomicInteger calls = new AtomicInteger();

    @Override
    public AdminDashboardSummaryResponse getSummary(LocalDate from, LocalDate to) {
      calls.incrementAndGet();
      return new AdminDashboardSummaryResponse(
          from,
          to,
          from.minusDays(27),
          from.minusDays(1),
          "VND",
          new AdminDashboardSummaryResponse.PeriodMetrics(0, 0, 0, 0, 0, 0, 0),
          new AdminDashboardSummaryResponse.PeriodMetrics(0, 0, 0, 0, 0, 0, 0));
    }

    @Override
    public AdminDashboardGmvResponse getGmvSeries(LocalDate from, LocalDate to) {
      calls.incrementAndGet();
      return new AdminDashboardGmvResponse(
          from, to, from.minusDays(27), from.minusDays(1), "VND", 0, 0, 0, List.of());
    }

    @Override
    public AdminDashboardTopEventsResponse getTopEvents(
        LocalDate from, LocalDate to, int limit, String sortBy) {
      calls.incrementAndGet();
      return new AdminDashboardTopEventsResponse(from, to, sortBy, limit, "VND", List.of());
    }
  }

  private static final class StubEventReportingService implements EventReportingService {
    private final AtomicInteger calls = new AtomicInteger();

    @Override
    public EventOverviewReportResponse getOverview(
        UUID organizationId, UUID actorId, UUID eventId) {
      calls.incrementAndGet();
      Instant now = Instant.parse("2026-11-27T10:00:00Z");
      return new EventOverviewReportResponse(
          eventId.toString(),
          "VND",
          FROM,
          TO,
          now,
          now,
          new EventOverviewReportResponse.Summary(0, 0, 0, 0, 0, 0, 0, 0.0d),
          List.of(),
          List.of(),
          List.of());
    }

    @Override
    public EventSalesDailyResponse getSalesDaily(
        UUID organizationId,
        UUID actorId,
        UUID eventId,
        LocalDate from,
        LocalDate to,
        String ticketClassId) {
      calls.incrementAndGet();
      return new EventSalesDailyResponse(
          eventId.toString(), from, to, "VND", 0, 0, 0, 0, 0, List.of());
    }

    @Override
    public EventCheckinStatsResponse getCheckinStats(
        UUID organizationId, UUID actorId, UUID eventId) {
      calls.incrementAndGet();
      return new EventCheckinStatsResponse(eventId.toString(), 0, 0, 0.0d, List.of());
    }
  }
}
