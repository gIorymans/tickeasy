package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.SalesPauseRequest;
import com.tickeasy.catalog.model.dto.event.SalesPauseStateResponse;
import com.tickeasy.catalog.service.SalesPauseAndModerationService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Organizer endpoints for pausing and resuming event ticket sales. */
@RestController
@RequestMapping(EventSalesPauseController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class EventSalesPauseController {

  public static final String BASE_PATH =
      "/api/v1/organizations/current/events/{eventId}/sales-pause";

  private final SalesPauseAndModerationService salesPauseAndModerationService;

  /** Pauses ticket sales for an approved or published event of the current organization. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SalesPauseStateResponse>> pauseSales(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody SalesPauseRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    UserRole actorRole = resolveOrganizerRole(actor.getRoles());
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPauseAndModerationService.pauseByOrganization(
                actor.getOrganizationId(),
                actor.getUserId(),
                actorRole,
                UUID.fromString(eventId),
                request)));
  }

  /** Resumes ticket sales for an event paused by the organization. */
  @DeleteMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SalesPauseStateResponse>> resumeSales(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    UserRole actorRole = resolveOrganizerRole(actor.getRoles());
    return ResponseEntity.ok(
        ApiResponse.success(
            salesPauseAndModerationService.resumeByOrganization(
                actor.getOrganizationId(),
                actor.getUserId(),
                actorRole,
                UUID.fromString(eventId))));
  }

  private UserRole resolveOrganizerRole(List<String> roles) {
    if (roles != null) {
      if (roles.contains(UserRole.ORG_MANAGER.name())) {
        return UserRole.ORG_MANAGER;
      }
      if (roles.contains(UserRole.EVENT_MANAGER.name())) {
        return UserRole.EVENT_MANAGER;
      }
    }
    return UserRole.ORG_MANAGER;
  }
}
