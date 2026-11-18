package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.featured.AddFeaturedEventRequest;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventOrderRequest;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventResponse;
import com.tickeasy.catalog.service.FeaturedEventService;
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
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Platform admin management of home-page featured events. Contract:
 * src/main/resources/openapi/admin-catalog-content.json.
 */
@RestController
@RequestMapping(AdminFeaturedEventController.BASE_PATH)
@RequiredArgsConstructor
public class AdminFeaturedEventController {
  public static final String BASE_PATH = "/api/v1/admin/featured-events";

  private final FeaturedEventService featuredEvents;

  /** Lists pinned events in display order with their current sale state. */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<List<FeaturedEventResponse>>> list() {
    return ResponseEntity.ok(ApiResponse.success(featuredEvents.list()));
  }

  /** Pins a PUBLISHED event at the end of the list. */
  @PostMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<FeaturedEventResponse>> add(
      @Valid @RequestBody AddFeaturedEventRequest request) {
    UserContext actor = UserContextHolder.require();
    UUID eventId = UUID.fromString(request.getEventId());
    FeaturedEventResponse created = featuredEvents.add(eventId, actor.getUserId());
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(created.eventId()).build().toUri();
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Unpins an event. */
  @DeleteMapping("/{eventId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<Void>> remove(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    featuredEvents.remove(UUID.fromString(eventId));
    return ResponseEntity.ok(ApiResponse.success(null, "Featured event removed"));
  }

  /** Replaces the display order; the body must list every pinned event exactly once. */
  @PutMapping("/order")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<List<FeaturedEventResponse>>> reorder(
      @Valid @RequestBody FeaturedEventOrderRequest request) {
    return ResponseEntity.ok(ApiResponse.success(featuredEvents.reorder(request)));
  }
}
