package com.tickeasy.analytics.controller;

import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardGmvResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardSummaryResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardTopEventsResponse;
import com.tickeasy.analytics.service.AdminDashboardService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import java.time.LocalDate;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(AdminDashboardController.BASE_PATH)
@RequiredArgsConstructor
public class AdminDashboardController {

  public static final String BASE_PATH = "/api/v1/admin/dashboard";

  private final AdminDashboardService adminDashboardService;

  @GetMapping("/summary")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDashboardSummaryResponse>> getSummary(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    return ResponseEntity.ok(ApiResponse.success(adminDashboardService.getSummary(from, to)));
  }

  @GetMapping("/gmv")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDashboardGmvResponse>> getGmv(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
    return ResponseEntity.ok(ApiResponse.success(adminDashboardService.getGmvSeries(from, to)));
  }

  @GetMapping("/top-events")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminDashboardTopEventsResponse>> getTopEvents(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(defaultValue = "10") int limit,
      @RequestParam(defaultValue = "gmv") String sortBy) {
    return ResponseEntity.ok(
        ApiResponse.success(adminDashboardService.getTopEvents(from, to, limit, sortBy)));
  }
}
