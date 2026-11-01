package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import com.tickeasy.catalog.service.FeePreviewService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Read-only estimated fee split for organization managers. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/fee-preview")
@RequiredArgsConstructor
public class FeePreviewController {
  private final FeePreviewService fees;

  @GetMapping
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<FeePreviewResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            fees.preview(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }
}
