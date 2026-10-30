package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.CreateTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.PatchPriceTierRequest;
import com.tickeasy.catalog.model.dto.event.PatchTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse;
import com.tickeasy.catalog.service.TicketTypeService;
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
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

/** Ticket types of an event of the current organization. */
@RestController
@RequestMapping(TicketTypeController.BASE_PATH)
@RequiredArgsConstructor
public class TicketTypeController {
  public static final String BASE_PATH =
      "/api/v1/organizations/current/events/{eventId}/ticket-types";

  private final TicketTypeService ticketTypes;

  /** Lists ticket types including price tiers for an accessible event. */
  @GetMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER, UserRole.CHECKIN_STAFF})
  public ResponseEntity<ApiResponse<List<TicketTypeResponse>>> list(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            ticketTypes.list(
                actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId))));
  }

  /** Adds a ticket type to a draft event. */
  @PostMapping
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<TicketTypeResponse>> create(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @Valid @RequestBody CreateTicketTypeRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    TicketTypeResponse created =
        ticketTypes.create(
            actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), request);
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(created.id()).build(eventId);
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Patches a ticket type before the event's first approval. */
  @PatchMapping("/{ticketTypeId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<TicketTypeResponse>> patch(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_TICKET_TYPE_ID_INVALID")
          String ticketTypeId,
      @Valid @RequestBody PatchTicketTypeRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            ticketTypes.patch(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                ticketTypeId,
                request)));
  }

  /** Deletes a ticket type before the event's first approval. */
  @DeleteMapping("/{ticketTypeId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<Void>> delete(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_TICKET_TYPE_ID_INVALID")
          String ticketTypeId) {
    UserContext actor = UserContextHolder.requireOrganization();
    ticketTypes.delete(
        actor.getOrganizationId(), actor.getUserId(), UUID.fromString(eventId), ticketTypeId);
    return ResponseEntity.ok(ApiResponse.success(null));
  }

  /** Creates a discounted price tier. */
  @PostMapping("/{ticketTypeId}/price-tiers")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<PriceTierResponse>> createTier(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_TICKET_TYPE_ID_INVALID")
          String ticketTypeId,
      @Valid @RequestBody CreatePriceTierRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    PriceTierResponse created =
        ticketTypes.createTier(
            actor.getOrganizationId(),
            actor.getUserId(),
            UUID.fromString(eventId),
            ticketTypeId,
            request);
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH)
            .pathSegment(ticketTypeId, "price-tiers", created.id())
            .build(eventId);
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Patches a discounted price tier. */
  @PatchMapping("/{ticketTypeId}/price-tiers/{priceTierId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<PriceTierResponse>> patchTier(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_TICKET_TYPE_ID_INVALID")
          String ticketTypeId,
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_PRICE_TIER_ID_INVALID")
          String priceTierId,
      @Valid @RequestBody PatchPriceTierRequest request) {
    UserContext actor = UserContextHolder.requireOrganization();
    return ResponseEntity.ok(
        ApiResponse.success(
            ticketTypes.patchTier(
                actor.getOrganizationId(),
                actor.getUserId(),
                UUID.fromString(eventId),
                ticketTypeId,
                priceTierId,
                request)));
  }

  /** Deletes a discounted price tier. */
  @DeleteMapping("/{ticketTypeId}/price-tiers/{priceTierId}")
  @RequireRole({UserRole.ORG_MANAGER, UserRole.EVENT_MANAGER})
  public ResponseEntity<ApiResponse<Void>> deleteTier(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "CATALOG_EVENT_ID_INVALID")
          String eventId,
      @PathVariable
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_TICKET_TYPE_ID_INVALID")
          String ticketTypeId,
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_PRICE_TIER_ID_INVALID")
          String priceTierId) {
    UserContext actor = UserContextHolder.requireOrganization();
    ticketTypes.deleteTier(
        actor.getOrganizationId(),
        actor.getUserId(),
        UUID.fromString(eventId),
        ticketTypeId,
        priceTierId);
    return ResponseEntity.ok(ApiResponse.success(null));
  }
}
