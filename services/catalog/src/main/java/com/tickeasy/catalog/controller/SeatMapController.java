package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.UpdateSeatMapRequest;
import com.tickeasy.catalog.service.SeatMapService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.dto.ApiResponse;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** REST endpoints for the current organization's seat-map templates. */
@RestController
@RequestMapping("/api/v1/organizations/current/seat-maps")
@RequiredArgsConstructor
public class SeatMapController {
  public static final String ORGANIZATION_ID_HEADER = "X-Organization-Id";

  private final SeatMapService seatMapService;

  /** Lists seat maps for events owned by the current organization. */
  @GetMapping
  @RequireRole("ROLE_ORGANIZER")
  public ApiResponse<List<SeatMapResponse>> list(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId) {
    return ApiResponse.success(seatMapService.list(organizationId));
  }

  /** Creates a seat-map template for an event owned by the current organization. */
  @PostMapping
  @RequireRole("ROLE_ORGANIZER")
  public ResponseEntity<ApiResponse<SeatMapResponse>> create(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @Valid @RequestBody CreateSeatMapRequest request) {
    SeatMapResponse response = seatMapService.create(organizationId, request);
    ApiResponse<SeatMapResponse> body =
        ApiResponse.<SeatMapResponse>builder()
            .success(true)
            .status(HttpStatus.CREATED.value())
            .code("SUCCESS")
            .message("Seat map created")
            .data(response)
            .build();
    return ResponseEntity.created(
            URI.create("/api/v1/organizations/current/seat-maps/" + response.getId()))
        .body(body);
  }

  /** Gets one seat-map template owned by the current organization. */
  @GetMapping("/{seatMapId}")
  @RequireRole("ROLE_ORGANIZER")
  public ApiResponse<SeatMapResponse> get(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String seatMapId) {
    return ApiResponse.success(seatMapService.get(organizationId, seatMapId));
  }

  /** Replaces one unlocked seat-map template owned by the current organization. */
  @PutMapping("/{seatMapId}")
  @RequireRole("ROLE_ORGANIZER")
  public ApiResponse<SeatMapResponse> update(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String seatMapId,
      @Valid @RequestBody UpdateSeatMapRequest request) {
    return ApiResponse.success(seatMapService.update(organizationId, seatMapId, request));
  }

  /** Deletes one unlocked, unused seat-map template owned by the current organization. */
  @DeleteMapping("/{seatMapId}")
  @RequireRole("ROLE_ORGANIZER")
  public ResponseEntity<Void> delete(
      @RequestHeader(value = ORGANIZATION_ID_HEADER, required = false) String organizationId,
      @PathVariable String seatMapId) {
    seatMapService.delete(organizationId, seatMapId);
    return ResponseEntity.noContent().build();
  }
}
