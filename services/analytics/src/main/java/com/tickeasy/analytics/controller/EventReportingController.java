package com.tickeasy.analytics.controller;

import com.tickeasy.analytics.model.dto.reporting.EventCheckinStatsResponse;
import com.tickeasy.analytics.model.dto.reporting.EventOverviewReportResponse;
import com.tickeasy.analytics.model.dto.reporting.EventSalesDailyResponse;
import com.tickeasy.analytics.service.EventReportingService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDate;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@Validated
@RestController
@RequestMapping(EventReportingController.BASE_PATH)
@RequiredArgsConstructor
public class EventReportingController {

  public static final String BASE_PATH = "/api/v1/organizations/current/events/{eventId}";

  private final EventReportingService eventReportingService;

  @GetMapping("/overview")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventOverviewReportResponse>> getOverview(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            eventReportingService.getOverview(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  @GetMapping("/sales-daily")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventSalesDailyResponse>> getSalesDaily(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) String ticketClassId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            eventReportingService.getSalesDaily(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                from,
                to,
                ticketClassId)));
  }

  @GetMapping("/checkin-stats")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<EventCheckinStatsResponse>> getCheckinStats(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            eventReportingService.getCheckinStats(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }
}
