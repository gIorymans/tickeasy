package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.EventBannerResponse;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.ReplaceCustomZonesRequest;
import com.tickeasy.catalog.model.dto.event.SelectEventSeatMapRequest;
import com.tickeasy.catalog.service.EventBannerService;
import com.tickeasy.catalog.service.EventSeatMapService;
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
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Banner and seat-map choice of an event of the current organization. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}")
@RequiredArgsConstructor
public class EventConfigurationController {
  private final EventBannerService banners;
  private final EventSeatMapService seatMaps;

  /** Replaces the banner with a validated uploaded image. */
  @PutMapping(value = "/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<EventBannerResponse>> replaceBanner(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @RequestPart("file") MultipartFile file) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            banners.replace(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), file)));
  }

  /** Selects a template and returns each session with its independent seat snapshot. */
  @PutMapping("/seat-map")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<List<EventSessionResponse>>> selectSeatMap(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody SelectEventSeatMapRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            seatMaps.select(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }

  /** Removes the selected template, for an event sold without a seat map. */
  @DeleteMapping("/seat-map")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<List<EventSessionResponse>>> clearSeatMap(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            seatMaps.clear(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Replaces the general admission zones the event defines for itself. */
  @PutMapping("/custom-zones")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<List<EventResponse.CustomZone>>> replaceCustomZones(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody ReplaceCustomZonesRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            seatMaps.replaceCustomZones(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request)));
  }
}
