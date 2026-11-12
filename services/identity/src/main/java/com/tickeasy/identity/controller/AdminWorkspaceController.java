package com.tickeasy.identity.controller;

import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminAuditLogQuery;
import com.tickeasy.identity.model.dto.request.AdminSearchRequest;
import com.tickeasy.identity.model.dto.request.CreateAdminDocumentViewRequest;
import com.tickeasy.identity.model.dto.response.AdminAuditLogResponse;
import com.tickeasy.identity.model.dto.response.AdminDocumentViewResponse;
import com.tickeasy.identity.model.dto.response.AdminQueueCountsResponse;
import com.tickeasy.identity.model.dto.response.AdminSearchResponse;
import com.tickeasy.identity.service.AdminAuditLogService;
import com.tickeasy.identity.service.AdminDocumentViewService;
import com.tickeasy.identity.service.AdminWorkspaceService;
import jakarta.validation.Valid;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Shared tools of the platform admin workspace. Every endpoint checks platform staff access in the
 * database and answers 403 IDENTITY_PLATFORM_STAFF_REQUIRED to anyone else.
 */
@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminWorkspaceController {

  private final AdminWorkspaceService adminWorkspaceService;
  private final AdminAuditLogService adminAuditLogService;
  private final AdminDocumentViewService adminDocumentViewService;

  /** Open, unclaimed and overdue items of the organizer application and change request queues. */
  @GetMapping("/queue-counts")
  public ResponseEntity<ApiResponse<AdminQueueCountsResponse>> getQueueCounts() {
    AdminQueueCountsResponse counts = adminWorkspaceService.getQueueCounts(currentAccountId());
    return ResponseEntity.ok(ApiResponse.success(counts));
  }

  /** Quick search by email, organization name, tax code or record id. */
  @GetMapping("/search")
  public ResponseEntity<ApiResponse<AdminSearchResponse>> search(
      @Valid AdminSearchRequest request) {
    AdminSearchResponse results = adminWorkspaceService.search(currentAccountId(), request);
    return ResponseEntity.ok(ApiResponse.success(results));
  }

  /** Audit trail of platform staff actions, newest first. */
  @GetMapping("/audit-logs")
  public ResponseEntity<ApiResponse<PageResponse<AdminAuditLogResponse>>> listAuditLogs(
      @Valid AdminAuditLogQuery query, @Valid PageRequest pageRequest) {
    PageResponse<AdminAuditLogResponse> page =
        adminAuditLogService.listAuditLogs(currentAccountId(), query, pageRequest);
    return ResponseEntity.ok(ApiResponse.success(page));
  }

  /** Audits the opening, then returns short-lived URLs to every document of the record. */
  @PostMapping("/document-views")
  public ResponseEntity<ApiResponse<AdminDocumentViewResponse>> openDocuments(
      @Valid @RequestBody CreateAdminDocumentViewRequest request) {
    AdminDocumentViewResponse documents =
        adminDocumentViewService.openDocuments(currentAccountId(), request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(documents));
  }

  private UUID currentAccountId() {
    return UserContextHolder.require().getUserId();
  }
}
