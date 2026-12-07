package com.tickeasy.analytics.controller;

import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementExportResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementSummaryResponse;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementExportRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementNoteRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.analytics.service.AdminSettlementService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@Validated
@RestController
@RequestMapping(AdminSettlementController.BASE_PATH)
@RequiredArgsConstructor
public class AdminSettlementController {

  public static final String BASE_PATH = "/api/v1/admin";

  private final AdminSettlementService adminSettlementService;

  @GetMapping("/settlements")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<PageResponse<AdminSettlementSummaryResponse>>> list(
      @RequestParam(required = false) String status,
      @RequestParam(required = false) @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orgId,
      @RequestParam(required = false)
          @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId,
      @RequestParam(required = false) String keyword,
      @RequestParam(defaultValue = "false") boolean nearPayoutDue,
      @Valid SortablePageRequest pageRequest) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSettlementService.list(
                status,
                parseUuid(orgId),
                parseUuid(eventId),
                keyword,
                nearPayoutDue,
                pageRequest)));
  }

  @GetMapping("/settlements/{settlementId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementDetailResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(adminSettlementService.get(UUID.fromString(settlementId))));
  }

  @PostMapping("/settlements/{settlementId}/approve")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementDetailResponse>> approve(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId) {
    UserContext actor = UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSettlementService.approve(UUID.fromString(settlementId), actor.getUserId())));
  }

  @PostMapping("/settlements/{settlementId}/holds")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementHoldResponse>> addHold(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId,
      @Valid @RequestBody CreateSettlementHoldRequest request) {
    UserContext actor = UserContextHolder.require();
    AdminSettlementHoldResponse hold =
        adminSettlementService.addHold(UUID.fromString(settlementId), actor.getUserId(), request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(hold));
  }

  @DeleteMapping("/settlements/{settlementId}/holds/{holdId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementHoldResponse>> releaseHold(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId,
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String holdId) {
    UserContextHolder.require();
    return ResponseEntity.ok(
        ApiResponse.success(
            adminSettlementService.releaseHold(
                UUID.fromString(settlementId), UUID.fromString(holdId))));
  }

  /**
   * Records one bank transfer to the organizer. Multipart form: the payout fields plus an optional
   * {@code proof} part (PNG, JPEG or PDF, at most 10 MB) stored privately in object storage.
   */
  @PostMapping(
      value = "/settlements/{settlementId}/payouts",
      consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementPayoutResponse>> recordPayout(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId,
      @Valid @ModelAttribute CreateSettlementPayoutRequest request,
      @RequestPart(value = "proof", required = false) MultipartFile proof) {
    UserContext actor = UserContextHolder.require();
    AdminSettlementPayoutResponse payout =
        adminSettlementService.recordPayout(
            UUID.fromString(settlementId), actor.getUserId(), request, proof);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(payout));
  }

  @PostMapping("/settlements/{settlementId}/notes")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementNoteResponse>> addNote(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId,
      @Valid @RequestBody CreateSettlementNoteRequest request) {
    UserContext actor = UserContextHolder.require();
    AdminSettlementNoteResponse note =
        adminSettlementService.addNote(UUID.fromString(settlementId), actor.getUserId(), request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(note));
  }

  @PostMapping("/settlement-exports")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminSettlementExportResponse>> createExport(
      @Valid @RequestBody(required = false) CreateSettlementExportRequest request) {
    UserContext actor = UserContextHolder.require();
    AdminSettlementExportResponse export =
        adminSettlementService.createExport(actor.getUserId(), request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(export));
  }

  private static UUID parseUuid(String raw) {
    return raw == null || raw.isBlank() ? null : UUID.fromString(raw);
  }
}
