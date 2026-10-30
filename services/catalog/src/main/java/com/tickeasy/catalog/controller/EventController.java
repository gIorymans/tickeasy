package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSummaryResponse;
import com.tickeasy.catalog.model.dto.event.ListEventsRequest;
import com.tickeasy.catalog.model.dto.event.PatchEventRequest;
import com.tickeasy.catalog.service.EventMutationService;
import com.tickeasy.catalog.service.EventService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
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

/** Current-organization content endpoints; Identity resolves current roles on every operation. */
@RestController
@RequestMapping(EventController.BASE_PATH)
@RequiredArgsConstructor
public class EventController {
  public static final String BASE_PATH = "/api/v1/organizations/current/events";

  private final EventService events;
  private final EventMutationService mutations;

  /** Lists minimal entries visible to active members, newest first. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<PageResponse<EventSummaryResponse>>> list(
      @Valid ListEventsRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(events.list(actor.getOrganizationId(), actor.getUserId(), request)));
  }

  /** Creates a draft and registers its creator in Identity before exposing it. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventResponse>> create(
      @Valid @RequestBody CreateEventRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    EventResponse created = events.create(actor.getOrganizationId(), actor.getUserId(), request);
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(created.id()).build().toUri();
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Reads content only for organization managers or assigned staff. */
  @GetMapping("/{eventId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<EventResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            events.get(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Patches content without bypassing approval of important changes. */
  @PatchMapping("/{eventId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventResponse>> patch(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody PatchEventRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            mutations.patch(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }

  /** Soft deletes only a never-approved draft; preserves all business documents. */
  @DeleteMapping("/{eventId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<Void>> delete(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    mutations.delete(actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId));
    return ResponseEntity.ok(ApiResponse.success(null, "Event deleted"));
  }
}
