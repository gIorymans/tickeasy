package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.DuplicateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.UpdateSeatMapRequest;
import com.tickeasy.catalog.service.SeatMapService;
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

/** REST endpoints for the current organization's seat-map templates. */
@RestController
@RequestMapping(SeatMapController.BASE_PATH)
@RequiredArgsConstructor
public class SeatMapController {
  public static final String BASE_PATH = "/api/v1/organizations/current/seat-maps";

  private final SeatMapService seatMaps;

  /** Lists seat maps for events owned by the current organization. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<List<SeatMapResponse>>> list() {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(ApiResponse.success(seatMaps.list(actor.getOrganizationId())));
  }

  /** Creates a seat-map template for an event owned by the current organization. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SeatMapResponse>> create(
      @Valid @RequestBody CreateSeatMapRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    SeatMapResponse created = seatMaps.create(actor.getOrganizationId(), request);
    return ResponseEntity.created(location(created.getId())).body(ApiResponse.created(created));
  }

  /** Gets one seat-map template owned by the current organization. */
  @GetMapping("/{seatMapId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SeatMapResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SEAT_MAP_ID_INVALID")
          String seatMapId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(seatMaps.get(actor.getOrganizationId(), seatMapId)));
  }

  /** Replaces one unlocked seat-map template owned by the current organization. */
  @PutMapping("/{seatMapId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SeatMapResponse>> update(
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SEAT_MAP_ID_INVALID")
          String seatMapId,
      @Valid @RequestBody UpdateSeatMapRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(seatMaps.update(actor.getOrganizationId(), seatMapId, request)));
  }

  /** Deletes one unlocked, unused seat-map template owned by the current organization. */
  @DeleteMapping("/{seatMapId}")
  @RequireRole(UserRole.ORG_MANAGER)
  public ResponseEntity<ApiResponse<Void>> delete(
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SEAT_MAP_ID_INVALID")
          String seatMapId) {
    UserContext actor = UserContextHolder.requireOrganization();
    seatMaps.delete(actor.getOrganizationId(), seatMapId);
    return ResponseEntity.ok(ApiResponse.success(null, "Seat map deleted"));
  }

  /** Duplicates a template into a new unlocked one with independent seat IDs. */
  @PostMapping("/{seatMapId}/duplicates")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<SeatMapResponse>> duplicate(
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_SEAT_MAP_ID_INVALID")
          String seatMapId,
      @Valid @RequestBody DuplicateSeatMapRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    SeatMapResponse copy =
        seatMaps.duplicate(actor.getOrganizationId(), actor.getUserId(), seatMapId, request);
    return ResponseEntity.created(location(copy.getId())).body(ApiResponse.created(copy));
  }

  private URI location(String seatMapId) {
    return UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(seatMapId).build().toUri();
  }
}
