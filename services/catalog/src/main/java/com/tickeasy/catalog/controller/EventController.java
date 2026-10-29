package com.tickeasy.catalog.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.EventListResponse;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.service.EventService;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Current-organization content endpoints; Identity resolves current roles on every operation. */
@RestController
@RequestMapping("/api/v1/organizations/current/events")
@RequiredArgsConstructor
public class EventController {
  private final EventService events;

  public record ContentResponse(EventResponse data) {}

  /** Lists minimal entries visible to active members with zero-based pagination. */
  @GetMapping
  public EventListResponse list(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @RequestParam(defaultValue = "0") int page,
      @RequestParam(name = "page_size", defaultValue = "20") int pageSize,
      @RequestParam(required = false) String status) {
    return events.list(org, page, pageSize, status);
  }

  /** Creates a draft and registers its creator in Identity before exposing it. */
  @PostMapping
  public ResponseEntity<ContentResponse> create(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @RequestBody JsonNode body) {
    EventResponse event = events.create(org, body);
    return ResponseEntity.created(URI.create("/api/v1/organizations/current/events/" + event.id()))
        .body(new ContentResponse(event));
  }

  /** Reads content only for organization managers or assigned staff. */
  @GetMapping("/{eventId}")
  public ContentResponse get(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new ContentResponse(events.get(org, eventId));
  }

  /** Patches content without bypassing approval of important changes. */
  @PatchMapping("/{eventId}")
  public ContentResponse patch(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    return new ContentResponse(events.patch(org, eventId, body));
  }

  /** Soft deletes only a never-approved draft; preserves all business documents. */
  @DeleteMapping("/{eventId}")
  public ResponseEntity<Void> delete(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    events.delete(org, eventId);
    return ResponseEntity.noContent().build();
  }
}
