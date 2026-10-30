package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.CreateTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.PatchPriceTierRequest;
import com.tickeasy.catalog.model.dto.event.PatchTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse;
import java.util.List;
import java.util.UUID;

/** Manages draft event ticket types and their automatic price tiers. */
public interface TicketTypeService {
  /**
   * Lists the ticket types with their price tiers.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor cannot read the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing
   */
  List<TicketTypeResponse> list(UUID organizationId, UUID actorId, UUID eventId);

  /**
   * Adds a ticket type without price tiers to an event that was never approved. When the event has
   * selected a seat-map template the zones and quantity must fit it.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing, reviewed, or
   *     changed concurrently, or the ticket type breaks a sale-window or seat-map rule
   */
  TicketTypeResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateTicketTypeRequest request);

  /** Updates supplied ticket type fields on an editable event. */
  TicketTypeResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      PatchTicketTypeRequest request);

  /** Removes a ticket type from an editable event. */
  void delete(UUID organizationId, UUID actorId, UUID eventId, String ticketTypeId);

  /** Adds a time or quantity based price tier. */
  PriceTierResponse createTier(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      CreatePriceTierRequest request);

  /** Updates supplied fields of a price tier. */
  PriceTierResponse patchTier(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      String priceTierId,
      PatchPriceTierRequest request);

  /** Removes a price tier from an editable event. */
  void deleteTier(
      UUID organizationId, UUID actorId, UUID eventId, String ticketTypeId, String priceTierId);
}
