package com.tickeasy.notification.controller;

import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.notification.model.dto.BroadcastAudienceRequest;
import com.tickeasy.notification.model.dto.BroadcastAudienceResponse;
import com.tickeasy.notification.model.dto.BroadcastResponse;
import com.tickeasy.notification.model.dto.CreateBroadcastRequest;
import com.tickeasy.notification.model.dto.ListBroadcastsRequest;
import com.tickeasy.notification.service.BroadcastService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Organizer broadcasts to the buyers of one event of the current organization. */
@RestController
@RequestMapping(BroadcastController.BASE_PATH)
@RequiredArgsConstructor
@Validated
public class BroadcastController {

  public static final String BASE_PATH =
      "/api/v1/organizations/current/events/{eventId}/broadcasts";

  private final BroadcastService broadcastService;

  /**
   * Lists the broadcasts of the event, newest first.
   *
   * @return HTTP 200 with one page of campaigns and their delivery progress
   */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<PageResponse<BroadcastResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_EVENT_ID_INVALID")
          String eventId,
      @Valid ListBroadcastsRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            broadcastService.list(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }

  /**
   * Counts the distinct recipients a broadcast would reach ({@code ?channel=EMAIL|SMS}), for the
   * whole event and for each session that has buyers.
   *
   * @return HTTP 200 with the counts
   */
  @GetMapping("/audience")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<BroadcastAudienceResponse>> audience(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_EVENT_ID_INVALID")
          String eventId,
      @Valid BroadcastAudienceRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            broadcastService.audience(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                request.resolvedChannel())));
  }

  /**
   * Creates a broadcast. Without {@code scheduledAt} it starts sending at once; with it, it waits
   * as {@code SCHEDULED}. Delivery is asynchronous, so the response shows the initial state.
   *
   * @return HTTP 201 with the campaign; 422 {@code NOTIFICATION_BROADCAST_NO_RECIPIENTS} when no
   *     buyer matches
   */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<BroadcastResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateBroadcastRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    BroadcastResponse created =
        broadcastService.create(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    URI location = URI.create(BASE_PATH.replace("{eventId}", eventId) + "/" + created.id());
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /**
   * Cancels a broadcast that has not started.
   *
   * @return HTTP 200 with the cancelled campaign; 404 {@code NOTIFICATION_BROADCAST_NOT_FOUND}; 409
   *     {@code NOTIFICATION_BROADCAST_ALREADY_STARTED}
   */
  @DeleteMapping("/{broadcastId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<BroadcastResponse>> cancel(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_EVENT_ID_INVALID")
          String eventId,
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_BROADCAST_ID_INVALID")
          String broadcastId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            broadcastService.cancel(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                UUID.fromString(broadcastId))));
  }
}
