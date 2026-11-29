package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.service.AdminEventQueryService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Platform admin view of approved events: about to open, on sale or with sales paused. */
@RestController
@RequestMapping(AdminEventController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminEventController {

  public static final String BASE_PATH = "/api/v1/admin/events";

  private final AdminEventQueryService adminEventQueryService;

  /**
   * Lists approved events in one sale state ({@code saleState=ON_SALE|SALE_PAUSED|UPCOMING},
   * default {@code ON_SALE}), optionally by keyword ({@code q}) or organization ({@code orgId}).
   */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<AdminEventSummaryResponse>>> list(
      @Valid AdminEventListQuery query) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(adminEventQueryService.listPublished(query)));
  }
}
