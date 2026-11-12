package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.ContentRemovalRequest;
import com.tickeasy.catalog.model.dto.event.ContentRemovalResponse;
import com.tickeasy.catalog.model.dto.event.SalesPauseRequest;
import com.tickeasy.catalog.model.dto.event.SalesPauseStateResponse;
import com.tickeasy.catalog.service.SalesPauseAndModerationService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administrator endpoints for emergency sales pause, sales resume, and content moderation. */
@RestController
@RequestMapping(AdminEventModerationController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminEventModerationController {

  public static final String BASE_PATH = "/api/v1/admin/events/{eventId}";

  private final SalesPauseAndModerationService salesPauseAndModerationService;

  /** Forces an emergency sales pause on an approved or published event. */
  @PostMapping("/sales-pause")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SalesPauseStateResponse>> pauseSales(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody SalesPauseRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPauseAndModerationService.pauseByAdmin(
                admin.getUserId(), UUID.fromString(eventId), request)));
  }

  /** Lifts a sales pause on an event regardless of who initiated the pause. */
  @DeleteMapping("/sales-pause")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<SalesPauseStateResponse>> resumeSales(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPauseAndModerationService.resumeByAdmin(
                admin.getUserId(), UUID.fromString(eventId))));
  }

  /** Removes violating content fields from an event and records moderation history. */
  @PostMapping("/content-removals")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<ContentRemovalResponse>> removeContent(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody ContentRemovalRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPauseAndModerationService.removeContent(
                admin.getUserId(), UUID.fromString(eventId), request)));
  }
}
