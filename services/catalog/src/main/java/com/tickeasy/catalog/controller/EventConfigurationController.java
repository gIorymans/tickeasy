package com.tickeasy.catalog.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.service.EventConfigurationService;
import java.net.URI;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Configuration APIs behind the Gateway; organization and user identity are gateway controlled. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}")
@RequiredArgsConstructor
public class EventConfigurationController {
  private final EventConfigurationService configuration;

  public record Result<T>(T data) {}

  public record Banner(String bannerUrl) {}

  /** Replaces the banner with a validated uploaded asset. */
  @PutMapping(value = "/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
  public Result<Banner> banner(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestPart("file") MultipartFile file) {
    return new Result<>(new Banner(configuration.banner(org, eventId, file)));
  }

  /** Lists active sessions for the event, including independent seat-map identifiers. */
  @GetMapping("/sessions")
  public Result<List<EventSessionResponse>> list(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(configuration.list(org, eventId));
  }

  /** Creates a never-approved draft session with all four UTC timestamps supplied. */
  @PostMapping("/sessions")
  public ResponseEntity<Result<EventSessionResponse>> create(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    EventSessionResponse session = configuration.create(org, eventId, body);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/" + eventId + "/sessions/" + session.id()))
        .body(new Result<>(session));
  }

  /** Patches draft schedule fields without bypassing approval or refund workflows. */
  @PatchMapping("/sessions/{sessionId}")
  public Result<EventSessionResponse> patch(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String sessionId,
      @RequestBody JsonNode body) {
    return new Result<>(configuration.patch(org, eventId, sessionId, body));
  }

  /** Soft deletes a draft session while retaining its data and seat snapshot for audit. */
  @DeleteMapping("/sessions/{sessionId}")
  public ResponseEntity<Void> delete(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String sessionId) {
    configuration.delete(org, eventId, sessionId);
    return ResponseEntity.noContent().build();
  }

  /** Selects a template and returns each active session's independent seat snapshot. */
  @PutMapping("/seat-map")
  public Result<List<EventSessionResponse>> seatMap(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    return new Result<>(configuration.seatMap(org, eventId, body));
  }
}
