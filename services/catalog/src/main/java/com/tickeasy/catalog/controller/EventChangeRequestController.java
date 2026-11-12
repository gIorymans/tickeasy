package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreateEventChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.service.EventChangeRequestService;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Organizer endpoints for creating and managing event change requests. */
@RestController
@RequestMapping(EventChangeRequestController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class EventChangeRequestController {

  public static final String BASE_PATH =
      "/api/v1/organizations/current/events/{eventId}/change-requests";

  private final EventChangeRequestService changeRequests;

  /** Submits a change request for an approved or published event. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateEventChangeRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(
            ApiResponse.success(
                changeRequests.create(
                    actor.getOrganizationId(),
                    actor.getUserId(),
                    UUID.fromString(eventId),
                    request)));
  }

  /** Lists all change requests submitted for an event, newest first. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<List<EventChangeRequestResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            changeRequests.listForOrganizer(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Retrieves details of a single event change request. */
  @GetMapping("/{requestId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> getDetail(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            changeRequests.getDetailForOrganizer(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                requestId)));
  }

  /** Cancels a pending change request. */
  @DeleteMapping("/{requestId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventChangeRequestResponse>> cancel(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CHANGE_REQUEST_ID_INVALID")
          String requestId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            changeRequests.cancel(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                requestId)));
  }
}
