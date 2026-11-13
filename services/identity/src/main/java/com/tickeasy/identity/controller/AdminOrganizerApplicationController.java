package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizerApplicationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse;
import com.tickeasy.identity.service.AdminOrganizerApplicationService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Platform staff review of organizer applications. Every endpoint checks platform staff access in
 * the database and answers 403 IDENTITY_PLATFORM_STAFF_REQUIRED to anyone else.
 */
@RestController
@RequestMapping("/api/v1/admin/organizer-applications")
@RequiredArgsConstructor
public class AdminOrganizerApplicationController {

  private final AdminOrganizerApplicationService applicationService;

  /** Submitted applications, oldest submission first unless sorted otherwise. */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<AdminOrganizerApplicationSummaryResponse>>>
      listApplications(
          @Valid AdminOrganizerApplicationQuery query, @Valid PageRequest pageRequest) {
    PageResponse<AdminOrganizerApplicationSummaryResponse> page =
        applicationService.listApplications(currentAccountId(), query, pageRequest);
    return ResponseEntity.ok(ApiResponse.success(page));
  }

  @GetMapping("/{applicationId}")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationDetailResponse>> getApplication(
      @PathVariable UUID applicationId) {
    AdminOrganizerApplicationDetailResponse application =
        applicationService.getApplication(currentAccountId(), applicationId);
    return ResponseEntity.ok(ApiResponse.success(application));
  }

  /** Takes a PENDING application for review; concurrent claims end with exactly one winner. */
  @PostMapping("/{applicationId}/claim")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationSummaryResponse>> claim(
      @PathVariable UUID applicationId) {
    AdminOrganizerApplicationSummaryResponse application =
        applicationService.claim(currentAccountId(), applicationId);
    return ResponseEntity.ok(ApiResponse.success(application));
  }

  /** Returns the caller's claimed application to the queue. */
  @PostMapping("/{applicationId}/release")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationSummaryResponse>> release(
      @PathVariable UUID applicationId) {
    AdminOrganizerApplicationSummaryResponse application =
        applicationService.release(currentAccountId(), applicationId);
    return ResponseEntity.ok(ApiResponse.success(application));
  }

  /** Activates the organization and makes the applicant its representative. */
  @PostMapping("/{applicationId}/approve")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationSummaryResponse>> approve(
      @PathVariable UUID applicationId) {
    AdminOrganizerApplicationSummaryResponse application =
        applicationService.approve(currentAccountId(), applicationId);
    return ResponseEntity.ok(ApiResponse.success(application));
  }

  /** Asks the applicant to fix the listed fields within the supplement deadline. */
  @PostMapping("/{applicationId}/supplement-requests")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationSummaryResponse>> requestSupplement(
      @PathVariable UUID applicationId,
      @Valid @RequestBody CreateOrganizerApplicationSupplementRequest request) {
    AdminOrganizerApplicationSummaryResponse application =
        applicationService.requestSupplement(currentAccountId(), applicationId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(application));
  }

  /** Rejects the application with a reason from the catalog. */
  @PostMapping("/{applicationId}/rejections")
  public ResponseEntity<ApiResponse<AdminOrganizerApplicationSummaryResponse>> reject(
      @PathVariable UUID applicationId,
      @Valid @RequestBody CreateOrganizerApplicationRejectionRequest request) {
    AdminOrganizerApplicationSummaryResponse application =
        applicationService.reject(currentAccountId(), applicationId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(application));
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
