package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.entity.Event;
import java.util.List;

/** Manages draft event ticket types and their automatic price tiers. */
public interface TicketTypeService {
  /** Returns the event's ticket types after checking event access. */
  List<Event.TicketClass> list(String org, String eventId);

  /** Adds a ticket type to an editable event. */
  Event.TicketClass create(String org, String eventId, JsonNode body);

  /** Updates supplied ticket type fields on an editable event. */
  Event.TicketClass patch(String org, String eventId, String ticketTypeId, JsonNode body);

  /** Removes a ticket type from an editable event. */
  void delete(String org, String eventId, String ticketTypeId);

  /** Adds a time or quantity based price tier. */
  Event.PriceTier createTier(String org, String eventId, String ticketTypeId, JsonNode body);

  /** Updates supplied fields of a price tier. */
  Event.PriceTier patchTier(
      String org, String eventId, String ticketTypeId, String priceTierId, JsonNode body);

  /** Removes a price tier from an editable event. */
  void deleteTier(String org, String eventId, String ticketTypeId, String priceTierId);
}
