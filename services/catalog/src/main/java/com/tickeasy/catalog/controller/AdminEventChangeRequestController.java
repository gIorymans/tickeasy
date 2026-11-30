package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.AdminChangeRequestListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.dto.event.RejectChangeRequest;
import com.tickeasy.catalog.service.EventChangeRequestService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping(AdminEventChangeRequestController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminEventChangeRequestController {

  public static final String BASE_PATH = "/api/v1/admin/event-change-requests";

  private final EventChangeRequestService changeRequests;

  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<EventChangeRequestResponse>>> list(
      @Valid AdminChangeRequestListQuery query) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(changeRequests.listForAdmin(admin.getUserId(), query)));
  }

  @GetMapping("/{requestId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> getDetail(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContextHolder.require();
    return ResponseEntity.ok(ApiResponse.success(changeRequests.getDetailForAdmin(requestId)));
  }

  @PostMapping("/{requestId}/claim")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> claim(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(changeRequests.claim(admin.getUserId(), requestId)));
  }

  @PostMapping("/{requestId}/release")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> release(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(changeRequests.release(admin.getUserId(), requestId)));
  }

  @PostMapping("/{requestId}/approve")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> approve(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId,
      @Valid @RequestBody(required = false) ApproveChangeRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(changeRequests.approve(admin.getUserId(), requestId, request)));
  }

  @PostMapping("/{requestId}/reject")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> reject(
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId,
      @Valid @RequestBody RejectChangeRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(changeRequests.reject(admin.getUserId(), requestId, request)));
  }
}
