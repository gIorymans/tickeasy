package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.seatmap.DuplicateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.service.SeatMapService;
import jakarta.validation.Valid;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** New duplication API using the standard envelope; existing seat-map contracts stay compatible. */
@RestController
@RequiredArgsConstructor
public class SeatMapDuplicateController {
  private final SeatMapService seatMaps;

  public record ContentResponse(SeatMapResponse data) {}

  /** Duplicates a template with current Identity authorization and independent seat IDs. */
  @PostMapping("/api/v1/organizations/current/seat-maps/{seatMapId}/duplicates")
  public ResponseEntity<ContentResponse> duplicate(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String seatMapId,
      @Valid @RequestBody DuplicateSeatMapRequest request) {
    SeatMapResponse result = seatMaps.duplicate(org, seatMapId, request);
    return ResponseEntity.created(
            URI.create("/api/v1/organizations/current/seat-maps/" + result.getId()))
        .body(new ContentResponse(result));
  }
}
