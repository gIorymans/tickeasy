package com.tickeasy.catalog.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse;
import com.tickeasy.catalog.service.TicketTypeService;
import java.net.URI;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Event ticket configuration routes behind the API Gateway. */
@RestController
@RequestMapping("/api/v1/organizations/current/events/{eventId}/ticket-types")
@RequiredArgsConstructor
public class TicketTypeController {
  private final TicketTypeService service;

  public record Result<T>(T data) {}

  /** Lists ticket types including price tiers for an accessible event. */
  @GetMapping
  public Result<List<TicketTypeResponse>> list(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId) {
    return new Result<>(service.list(org, eventId).stream().map(TicketTypeResponse::from).toList());
  }

  /** Creates a draft ticket type and returns its generated identifier. */
  @PostMapping
  public ResponseEntity<Result<TicketTypeResponse>> create(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @RequestBody JsonNode body) {
    var result = service.create(org, eventId, body);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/"
                    + eventId
                    + "/ticket-types/"
                    + result.getId().toHexString()))
        .body(new Result<>(TicketTypeResponse.from(result)));
  }

  /** Patches an unapproved ticket type. */
  @PatchMapping("/{ticketTypeId}")
  public Result<TicketTypeResponse> patch(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String ticketTypeId,
      @RequestBody JsonNode body) {
    return new Result<>(TicketTypeResponse.from(service.patch(org, eventId, ticketTypeId, body)));
  }

  /** Removes an unapproved ticket type. */
  @DeleteMapping("/{ticketTypeId}")
  public ResponseEntity<Void> delete(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String ticketTypeId) {
    service.delete(org, eventId, ticketTypeId);
    return ResponseEntity.noContent().build();
  }

  /** Creates a draft price tier for a ticket type. */
  @PostMapping("/{ticketTypeId}/price-tiers")
  public ResponseEntity<Result<PriceTierResponse>> createTier(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String ticketTypeId,
      @RequestBody JsonNode body) {
    var result = service.createTier(org, eventId, ticketTypeId, body);
    return ResponseEntity.created(
            URI.create(
                "/api/v1/organizations/current/events/"
                    + eventId
                    + "/ticket-types/"
                    + ticketTypeId
                    + "/price-tiers/"
                    + result.getId().toHexString()))
        .body(new Result<>(PriceTierResponse.from(result)));
  }

  /** Patches a draft price tier. */
  @PatchMapping("/{ticketTypeId}/price-tiers/{priceTierId}")
  public Result<PriceTierResponse> patchTier(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String ticketTypeId,
      @PathVariable String priceTierId,
      @RequestBody JsonNode body) {
    return new Result<>(
        PriceTierResponse.from(service.patchTier(org, eventId, ticketTypeId, priceTierId, body)));
  }

  /** Removes a draft price tier. */
  @DeleteMapping("/{ticketTypeId}/price-tiers/{priceTierId}")
  public ResponseEntity<Void> deleteTier(
      @RequestHeader(value = "X-Organization-Id", required = false) String org,
      @PathVariable String eventId,
      @PathVariable String ticketTypeId,
      @PathVariable String priceTierId) {
    service.deleteTier(org, eventId, ticketTypeId, priceTierId);
    return ResponseEntity.noContent().build();
  }
}
