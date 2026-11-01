package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.catalog.service.PublicEventService;
import com.tickeasy.common.dto.ApiResponse;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public city picker; no login needed. */
@RestController
@RequestMapping("/api/v1/cities")
@RequiredArgsConstructor
public class PublicCityController {
  private final PublicEventService events;

  /**
   * Lists the cities that have published upcoming events.
   *
   * @return HTTP 200 with the cities ordered by code
   */
  @GetMapping
  public ResponseEntity<ApiResponse<List<PublicEventSummaryResponse.City>>> list() {
    return ResponseEntity.ok(ApiResponse.success(events.cities()));
  }
}
