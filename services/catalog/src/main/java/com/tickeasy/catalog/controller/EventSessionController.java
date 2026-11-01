package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreateEventSessionRequest;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventSessionRequest;
import com.tickeasy.catalog.service.EventSessionService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

/** Sessions of an event of the current organization; Identity resolves current roles. */
@RestController
@RequestMapping(EventSessionController.BASE_PATH)
@RequiredArgsConstructor
public class EventSessionController {
  public static final String BASE_PATH = "/api/v1/organizations/current/events/{eventId}/sessions";

  private final EventSessionService sessions;

  /** Lists sessions with their independent seat-map identifiers. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<List<EventSessionResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            sessions.list(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Creates a session of a never-approved event; all four UTC instants are supplied. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventSessionResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateEventSessionRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    EventSessionResponse created =
        sessions.create(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(created.id()).build(eventId);
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Patches the schedule of a scheduled session without bypassing approval or refunds. */
  @PatchMapping("/{sessionId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventSessionResponse>> patch(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SESSION_ID_INVALID")
          String sessionId,
      @Valid @RequestBody PatchEventSessionRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            sessions.patch(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                sessionId,
                request)));
  }

  /** Soft deletes a scheduled session while retaining its data and seat snapshot for audit. */
  @DeleteMapping("/{sessionId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<Void>> delete(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SESSION_ID_INVALID")
          String sessionId) {
    UserContext actor = UserContextHolder.requireOrganization();
    sessions.delete(
        actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), sessionId);
    return ResponseEntity.ok(ApiResponse.success(null, "Session deleted"));
  }
}
