package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.service.EventSubmissionService;
import com.tickeasy.catalog.service.OrganizationSuspensionService;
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
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Organizer endpoints for submitting and managing event approval reviews. */
@RestController
@RequestMapping(EventSubmissionController.BASE_PATH)
@RequiredArgsConstructor
public class EventSubmissionController {
  public static final String BASE_PATH =
      "/api/v1/organizations/current/events/{eventId}/submissions";

  private final EventSubmissionService submissions;
  private final OrganizationSuspensionService suspensionService;

  /** Submits a draft or rejected event for administrator approval review. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> submit(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    suspensionService.requireNotSuspended(actor.getOrganizationId());
    return ResponseEntity.ok(
        ApiResponse.success(
            submissions.submit(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Cancels a pending approval review before an administrator claims it. */
  @DeleteMapping("/current")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> cancelCurrentSubmission(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            submissions.cancelSubmission(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Views the current approval submission state and any reviewer notes. */
  @GetMapping("/current")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<EventSubmissionResponse>> getCurrentSubmission(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            submissions.getCurrentSubmission(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }
}
