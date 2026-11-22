package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationContentRemovalRequest;
import com.tickeasy.identity.model.dto.request.ReactivateOrganizationRequest;
import com.tickeasy.identity.model.dto.request.ReassignOrganizationRepresentativeRequest;
import com.tickeasy.identity.model.dto.request.SuspendOrganizationRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationSummaryResponse;
import com.tickeasy.identity.service.AdminOrganizationService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Platform staff management of approved organizations. Every endpoint checks platform staff access
 * in the database and answers 403 IDENTITY_PLATFORM_STAFF_REQUIRED to anyone else.
 */
@RestController
@RequestMapping("/api/v1/admin/organizations")
@RequiredArgsConstructor
public class AdminOrganizationController {

  private final AdminOrganizationService organizationService;

  /** Approved organizations, sorted by legal name unless sorted otherwise. */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<AdminOrganizationSummaryResponse>>>
      listOrganizations(@Valid AdminOrganizationQuery query, @Valid PageRequest pageRequest) {
    PageResponse<AdminOrganizationSummaryResponse> page =
        organizationService.listOrganizations(currentAccountId(), query, pageRequest);
    return ResponseEntity.ok(ApiResponse.success(page));
  }

  @GetMapping("/{organizationId}")
  public ResponseEntity<ApiResponse<AdminOrganizationDetailResponse>> getOrganization(
      @PathVariable UUID organizationId) {
    AdminOrganizationDetailResponse organization =
        organizationService.getOrganization(currentAccountId(), organizationId);
    return ResponseEntity.ok(ApiResponse.success(organization));
  }

  /** Active members, the representative first. */
  @GetMapping("/{organizationId}/members")
  public ResponseEntity<ApiResponse<List<AdminOrganizationMemberResponse>>> listMembers(
      @PathVariable UUID organizationId) {
    List<AdminOrganizationMemberResponse> members =
        organizationService.listMembers(currentAccountId(), organizationId);
    return ResponseEntity.ok(ApiResponse.success(members));
  }

  /**
   * Suspends the organization and starts the suspension saga: Catalog pauses the events on sale
   * after the outbox event reaches Kafka. Tickets already sold stay valid.
   */
  @PostMapping("/{organizationId}/suspend")
  public ResponseEntity<ApiResponse<AdminOrganizationDetailResponse>> suspend(
      @PathVariable UUID organizationId, @Valid @RequestBody SuspendOrganizationRequest request) {
    AdminOrganizationDetailResponse organization =
        organizationService.suspend(currentAccountId(), organizationId, request);
    return ResponseEntity.ok(ApiResponse.success(organization));
  }

  /** Lifts the suspension; Catalog resumes only the events that this suspension paused. */
  @PostMapping("/{organizationId}/reactivate")
  public ResponseEntity<ApiResponse<AdminOrganizationDetailResponse>> reactivate(
      @PathVariable UUID organizationId,
      @Valid @RequestBody ReactivateOrganizationRequest request) {
    AdminOrganizationDetailResponse organization =
        organizationService.reactivate(currentAccountId(), organizationId, request);
    return ResponseEntity.ok(ApiResponse.success(organization));
  }

  /** Appoints another active organization manager as representative. */
  @PutMapping("/{organizationId}/representative")
  public ResponseEntity<ApiResponse<AdminOrganizationDetailResponse>> reassignRepresentative(
      @PathVariable UUID organizationId,
      @Valid @RequestBody ReassignOrganizationRepresentativeRequest request) {
    AdminOrganizationDetailResponse organization =
        organizationService.reassignRepresentative(currentAccountId(), organizationId, request);
    return ResponseEntity.ok(ApiResponse.success(organization));
  }

  /** Takes down the display name, logo or description of a violating organization. */
  @PostMapping("/{organizationId}/content-removals")
  public ResponseEntity<ApiResponse<AdminOrganizationDetailResponse>> removeContent(
      @PathVariable UUID organizationId,
      @Valid @RequestBody CreateOrganizationContentRemovalRequest request) {
    AdminOrganizationDetailResponse organization =
        organizationService.removeContent(currentAccountId(), organizationId, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(organization));
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
