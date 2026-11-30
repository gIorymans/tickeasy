package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.service.AdminEventService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(AdminEventQueryController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminEventQueryController {

  public static final String BASE_PATH = "/api/v1/admin/events";

  private final AdminEventService adminEvents;

  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<AdminEventSummaryResponse>>> list(
      @Valid AdminEventListQuery query) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(adminEvents.list(query)));
  }

  @GetMapping("/{eventId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminEventDetailResponse>> getDetail(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(adminEvents.getDetail(UUID.fromString(eventId))));
  }
}
