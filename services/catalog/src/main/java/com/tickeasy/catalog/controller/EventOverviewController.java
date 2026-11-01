package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.EventOverviewResponse;
import com.tickeasy.catalog.service.EventOverviewService;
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
import org.springframework.web.bind.annotation.RestController;

/** Overview tab of an event of the current organization. */
@RestController
@RequiredArgsConstructor
public class EventOverviewController {
  private final EventOverviewService overview;

  /** Reads inventory, sessions and sales figures of one event. */
  @GetMapping("/api/v1/organizations/current/events/{eventId}/overview")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventOverviewResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            overview.get(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }
}
