package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizationChangeRequestQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestSummaryResponse;
import com.tickeasy.identity.service.AdminOrganizationChangeRequestService;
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
 * Platform staff review of legal and payout change requests. Every endpoint checks platform staff
 * access in the database and answers 403 IDENTITY_PLATFORM_STAFF_REQUIRED to anyone else.
 */
@RestController
@RequestMapping("/api/v1/admin/organization-change-requests")
@RequiredArgsConstructor
public class AdminOrganizationChangeRequestController {

  private final AdminOrganizationChangeRequestService changeRequestService;

  /** Legal change requests, oldest submission first unless sorted otherwise. */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<AdminOrganizationChangeRequestSummaryResponse>>>
      listChangeRequests(
          @Valid AdminOrganizationChangeRequestQuery query, @Valid PageRequest pageRequest) {
    PageResponse<AdminOrganizationChangeRequestSummaryResponse> page =
        changeRequestService.listChangeRequests(currentAccountId(), query, pageRequest);
    return ResponseEntity.ok(ApiResponse.success(page));
  }

  /** The data in effect next to the proposal, with documents and review history fields. */
  @GetMapping("/{changeRequestId}")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestDetailResponse>> getChangeRequest(
      @PathVariable UUID changeRequestId) {
    AdminOrganizationChangeRequestDetailResponse changeRequest =
        changeRequestService.getChangeRequest(currentAccountId(), changeRequestId);
    return ResponseEntity.ok(ApiResponse.success(changeRequest));
  }

  /** Takes a PENDING request for review; concurrent claims end with exactly one winner. */
  @PostMapping("/{changeRequestId}/claim")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestSummaryResponse>> claim(
      @PathVariable UUID changeRequestId) {
    AdminOrganizationChangeRequestSummaryResponse changeRequest =
        changeRequestService.claim(currentAccountId(), changeRequestId);
    return ResponseEntity.ok(ApiResponse.success(changeRequest));
  }

  /** Returns the caller's claimed request to the queue. */
  @PostMapping("/{changeRequestId}/release")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestSummaryResponse>> release(
      @PathVariable UUID changeRequestId) {
    AdminOrganizationChangeRequestSummaryResponse changeRequest =
        changeRequestService.release(currentAccountId(), changeRequestId);
    return ResponseEntity.ok(ApiResponse.success(changeRequest));
  }

  /** Applies the proposed legal data to the organization. */
  @PostMapping("/{changeRequestId}/approve")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestSummaryResponse>> approve(
      @PathVariable UUID changeRequestId) {
    AdminOrganizationChangeRequestSummaryResponse changeRequest =
        changeRequestService.approve(currentAccountId(), changeRequestId);
    return ResponseEntity.ok(ApiResponse.success(changeRequest));
  }

  /** Asks the representative to fix or explain the listed fields within the deadline. */
  @PostMapping("/{changeRequestId}/supplement-requests")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestSummaryResponse>>
      requestSupplement(
          @PathVariable UUID changeRequestId,
          @Valid @RequestBody CreateOrganizationChangeSupplementRequest request) {
    AdminOrganizationChangeRequestSummaryResponse changeRequest =
        changeRequestService.requestSupplement(currentAccountId(), changeRequestId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(changeRequest));
  }

  /** Rejects the request with a reason from the catalog; the current legal data stays. */
  @PostMapping("/{changeRequestId}/rejections")
  public ResponseEntity<ApiResponse<AdminOrganizationChangeRequestSummaryResponse>> reject(
      @PathVariable UUID changeRequestId,
      @Valid @RequestBody CreateOrganizationChangeRejectionRequest request) {
    AdminOrganizationChangeRequestSummaryResponse changeRequest =
        changeRequestService.reject(currentAccountId(), changeRequestId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(changeRequest));
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
