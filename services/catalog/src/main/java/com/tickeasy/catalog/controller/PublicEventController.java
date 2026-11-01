package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionRequest;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.catalog.service.PublicEventService;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public event discovery for guests; no authentication and no identity headers are used. */
@RestController
@RequestMapping("/api/v1/events")
@RequiredArgsConstructor
public class PublicEventController {
  private final PublicEventService events;

  /**
   * Searches published events with zero-based pagination.
   *
   * @return HTTP 200 with the page in {@code data} and pagination in {@code meta}
   */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<PublicEventSummaryResponse>>> list(
      @Valid PublicEventQuery query) {
    return ResponseEntity.ok(ApiResponse.success(events.list(query)));
  }

  /**
   * Suggests event names for the typed keyword.
   *
   * @return HTTP 200 with at most {@code limit} suggestions
   */
  @GetMapping("/suggestions")
  public ResponseEntity<ApiResponse<java.util.List<PublicEventSuggestionResponse>>> suggestions(
      @Valid PublicEventSuggestionRequest request) {
    return ResponseEntity.ok(ApiResponse.success(events.suggest(request)));
  }

  /**
   * Reads the public detail of one event.
   *
   * @return HTTP 200 with the event, or 404 if no public event has the slug
   */
  @GetMapping("/{slug}")
  public ResponseEntity<ApiResponse<PublicEventDetailResponse>> get(
      @PathVariable
          @Size(max = 400, message = "CATALOG_EVENT_SLUG_INVALID")
          @Pattern(regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "CATALOG_EVENT_SLUG_INVALID")
          String slug) {
    return ResponseEntity.ok(ApiResponse.success(events.get(slug)));
  }
}
