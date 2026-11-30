package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.AdminEventReviewCountsResponse;
import com.tickeasy.catalog.service.AdminEventReviewCountsService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(AdminEventReviewCountsController.BASE_PATH)
@RequiredArgsConstructor
public class AdminEventReviewCountsController {

  public static final String BASE_PATH = "/api/v1/admin/event-review-counts";

  private final AdminEventReviewCountsService reviewCounts;

  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminEventReviewCountsResponse>> getCounts() {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(reviewCounts.getCounts()));
  }
}
