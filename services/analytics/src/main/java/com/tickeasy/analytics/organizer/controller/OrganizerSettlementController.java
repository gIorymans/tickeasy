package com.tickeasy.analytics.organizer.controller;

import com.tickeasy.analytics.organizer.dto.settlement.SettlementDetailResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementStatementResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementSummaryResponse;
import com.tickeasy.analytics.organizer.service.OrganizerSettlementService;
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
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Settlements of the current organization; organization managers only. */
@RestController
@RequestMapping(OrganizerSettlementController.BASE_PATH)
@RequiredArgsConstructor
public class OrganizerSettlementController {
  public static final String BASE_PATH = "/api/v1/organizations/current/settlements";

  private final OrganizerSettlementService settlements;

  /** Lists settlements, filtered by status and event, newest first by default. */
  @GetMapping
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<PageResponse<SettlementSummaryResponse>>> list(
      @RequestParam(required = false) String status,
      @RequestParam(required = false)
          @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID")
          String eventId,
      @Valid SortablePageRequest pageRequest) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            settlements.list(
                actor.getOrganizationId(),
                actor.getUserId(),
                status,
                eventId == null ? null : UUID.fromString(eventId),
                pageRequest)));
  }

  /** Gets settlement figures, active holds, payouts and the remaining debt. */
  @GetMapping("/{settlementId}")
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<SettlementDetailResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            settlements.get(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(settlementId))));
  }

  /** Gets the line-by-line statement of a settlement as JSON. */
  @GetMapping("/{settlementId}/statement")
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<SettlementStatementResponse>> getStatement(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_SETTLEMENT_ID_INVALID")
          String settlementId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            settlements.getStatement(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(settlementId))));
  }
}
