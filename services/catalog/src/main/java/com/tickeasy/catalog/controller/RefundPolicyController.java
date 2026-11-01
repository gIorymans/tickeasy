package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateRefundPolicyRequest;
import com.tickeasy.catalog.service.RefundPolicyService;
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

/** Organizer refund-policy endpoints. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/refund-policy")
@RequiredArgsConstructor
public class RefundPolicyController {
  private final RefundPolicyService policies;

  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<RefundPolicyResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            policies.get(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  @PutMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<RefundPolicyResponse>> put(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody UpdateRefundPolicyRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            policies.put(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }
}
