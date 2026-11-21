package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionSummaryResponse;
import com.tickeasy.catalog.model.dto.event.AdminSubmissionListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.RejectSubmissionRequest;
import com.tickeasy.catalog.service.AdminEventSubmissionService;
import com.tickeasy.catalog.service.EventSubmissionService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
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
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Administrator endpoints for managing the event submission review queue. */
@RestController
@RequestMapping(AdminEventSubmissionController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class AdminEventSubmissionController {
  public static final String BASE_PATH = "/api/v1/admin/event-submissions";

  private final EventSubmissionService submissions;
  private final AdminEventSubmissionService adminSubmissions;

  /** Lists event approval submissions matching filtering and pagination criteria. */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<AdminEventSubmissionSummaryResponse>>> list(
      @Valid AdminSubmissionListQuery query) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(submissions.listAdminSubmissions(admin.getUserId(), query)));
  }

  /** Retrieves the comprehensive details of an event submission for administrator review. */
  @GetMapping("/{eventId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminEventSubmissionDetailResponse>> getDetail(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(adminSubmissions.getDetail(UUID.fromString(eventId))));
  }

  /** Claims an event submission for review, moving it from PENDING to IN_REVIEW. */
  @PostMapping("/{eventId}/claim")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> claim(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(adminSubmissions.claim(admin.getUserId(), UUID.fromString(eventId))));
  }

  /** Releases a claimed event submission back to the PENDING queue. */
  @PostMapping("/{eventId}/release")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> release(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(adminSubmissions.release(admin.getUserId(), UUID.fromString(eventId))));
  }

  /** Approves an event submission, locking platform fees and enqueuing an EVENT_APPROVED event. */
  @PostMapping("/{eventId}/approve")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> approve(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody(required = false) ApproveSubmissionRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSubmissions.approve(admin.getUserId(), UUID.fromString(eventId), request)));
  }

  /** Rejects an event submission with a mandatory review note. */
  @PostMapping("/{eventId}/reject")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> reject(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody RejectSubmissionRequest request) {
    UserContext admin = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSubmissions.reject(admin.getUserId(), UUID.fromString(eventId), request)));
  }
}
