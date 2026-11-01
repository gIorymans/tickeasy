package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateSalesPolicyRequest;
import com.tickeasy.catalog.service.SalesPolicyService;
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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read access to an event's buyer-facing sales controls. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/sales-policy")
@RequiredArgsConstructor
public class SalesPolicyController {
  private final SalesPolicyService salesPolicy;

  /** Returns saved controls or their defaults when the event has not configured them. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<SalesPolicyResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPolicy.get(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Replaces all sales controls while preserving the event's approval state. */
  @PutMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SalesPolicyResponse>> put(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody UpdateSalesPolicyRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPolicy.put(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }
}
