package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.CreateTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.PatchPriceTierRequest;
import com.tickeasy.catalog.model.dto.event.PatchTicketTypeRequest;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.service.TicketTypeService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.validation.Patterns;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;

/** Draft ticket configuration is one embedded event document, updated under its revision guard. */
@Service
@RequiredArgsConstructor
public class TicketTypeServiceImpl implements TicketTypeService {
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final GuardedEventWriter writer;
  private final TicketTypeRules rules;
  private final TicketTypeMapper mapper;

  @Override
  public List<TicketTypeResponse> list(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    return classes(event).stream().map(mapper::toResponse).toList();
  }

  @Override
  public TicketTypeResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateTicketTypeRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    Event.TicketClass ticket = mapper.toNewTicketClass(request);
    TicketTypeRules.inheritSaleWindow(ticket, event);
    TicketTypeRules.derivePerOrderCap(ticket, TicketTypeRules.accountLimit(event));
    rules.validate(ticket, event);
    List<Event.TicketClass> classes = classes(event);
    classes.add(ticket);
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(ticket);
  }

  /** Patches a ticket type while preserving its existing tiers. */
  @Override
  public TicketTypeResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      PatchTicketTypeRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    applyType(ticket, request, event);
    for (Event.PriceTier tier : tiers(ticket)) {
      validateTier(tier, ticket);
    }
    // A price or quantity change must not leave an unreachable or oversized group discount.
    if (ticket.getGroupDiscounts() != null) {
      for (Event.GroupDiscount discount : ticket.getGroupDiscounts()) {
        if (!GroupDiscountServiceImpl.fits(ticket, discount)) {
          throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID);
        }
      }
    }
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(ticket);
  }

  /** Deletes a ticket type on an unapproved draft. */
  @Override
  public void delete(UUID organizationId, UUID actorId, UUID eventId, String ticketTypeId) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    classes.remove(ticket);
    writer.updateTicketClasses(event, classes);
  }

  /** Creates a price tier under an existing ticket type. */
  @Override
  public PriceTierResponse createTier(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      CreatePriceTierRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    Event.PriceTier tier = mapper.toNewPriceTier(request);
    validateTier(tier, ticket);
    List<Event.PriceTier> tiers = tiers(ticket);
    tiers.add(tier);
    ticket.setPriceTiers(tiers);
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(tier);
  }

  /** Patches an existing price tier. */
  @Override
  public PriceTierResponse patchTier(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String ticketTypeId,
      String priceTierId,
      PatchPriceTierRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    Event.PriceTier tier = tier(ticket, priceTierId);
    applyTier(tier, request, ticket);
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(tier);
  }

  /** Deletes an existing price tier. */
  @Override
  public void deleteTier(
      UUID organizationId, UUID actorId, UUID eventId, String ticketTypeId, String priceTierId) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    List<Event.PriceTier> tiers = tiers(ticket);
    tiers.remove(tier(ticket, priceTierId));
    ticket.setPriceTiers(tiers);
    writer.updateTicketClasses(event, classes);
  }

  private List<Event.TicketClass> classes(Event event) {
    return new ArrayList<>(event.getTicketClasses() == null ? List.of() : event.getTicketClasses());
  }

  private List<Event.PriceTier> tiers(Event.TicketClass ticket) {
    return new ArrayList<>(ticket.getPriceTiers() == null ? List.of() : ticket.getPriceTiers());
  }

  private Event.TicketClass ticket(List<Event.TicketClass> classes, String value) {
    String id = ticketTypeKey(value);
    return classes.stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_TICKET_TYPE_NOT_FOUND));
  }

  private Event.PriceTier tier(Event.TicketClass ticket, String value) {
    ObjectId id = id(value, ErrorCode.CATALOG_PRICE_TIER_ID_INVALID);
    return tiers(ticket).stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_PRICE_TIER_NOT_FOUND));
  }

  /** Ticket type ids are canonical UUID strings; compared in lowercase. */
  private String ticketTypeKey(String value) {
    if (value == null || !value.matches(Patterns.UUID)) {
      throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_ID_INVALID);
    }
    return value.toLowerCase(Locale.ROOT);
  }

  private ObjectId id(String value, ErrorCode code) {
    if (value == null || !ObjectId.isValid(value)) {
      throw new EventException(code);
    }
    return new ObjectId(value);
  }

  private void applyType(Event.TicketClass ticket, PatchTicketTypeRequest request, Event event) {
    Set<String> fields = request.getSuppliedFields();
    if (fields.contains("name")) {
      ticket.setName(mapper.toLocalizedText(request.getName()));
    }
    if (fields.contains("price")) {
      ticket.setPrice(request.getPrice());
    }
    if (fields.contains("totalQuantity")) {
      ticket.setTotalQuantity(request.getTotalQuantity());
    }
    if (fields.contains("seatType")) {
      ticket.setSeatType(SeatType.valueOf(request.getSeatType()));
    }
    if (fields.contains("zones")) {
      ticket.setZones(List.copyOf(request.getZones()));
    }
    // A supplied per-type window or per-order cap is ignored: see TicketTypeRules.
    TicketTypeRules.inheritSaleWindow(ticket, event);
    TicketTypeRules.derivePerOrderCap(ticket, TicketTypeRules.accountLimit(event));
    rules.validate(ticket, event);
  }

  private void applyTier(
      Event.PriceTier tier, PatchPriceTierRequest request, Event.TicketClass ticket) {
    Set<String> fields = request.getSuppliedFields();
    if (fields.contains("type")) {
      PriceTierType type = PriceTierType.valueOf(request.getType());
      if (type != tier.getType()) {
        // A type switch must not keep the previous type's condition.
        tier.setStartsAt(null);
        tier.setEndsAt(null);
        tier.setQuantity(null);
      }
      tier.setType(type);
    }
    if (fields.contains("price")) {
      tier.setPrice(request.getPrice());
    }
    if (fields.contains("startsAt")) {
      tier.setStartsAt(request.getStartsAt());
    }
    if (fields.contains("endsAt")) {
      tier.setEndsAt(request.getEndsAt());
    }
    if (fields.contains("quantity")) {
      tier.setQuantity(request.getQuantity());
    }
    validateTier(tier, ticket);
  }

  private void validateTier(Event.PriceTier tier, Event.TicketClass ticket) {
    if (tier.getType() == null) {
      throw new EventException(ErrorCode.CATALOG_PRICE_TIER_TYPE_REQUIRED);
    }
    if (tier.getPrice() == null) {
      throw new EventException(ErrorCode.CATALOG_PRICE_TIER_PRICE_REQUIRED);
    }
    if (tier.getPrice() >= ticket.getPrice()) {
      throw new EventException(ErrorCode.CATALOG_PRICE_TIER_PRICE_NOT_DISCOUNTED);
    }
    if (tier.getType() == PriceTierType.TIME) {
      if (tier.getStartsAt() == null
          || tier.getEndsAt() == null
          || !tier.getEndsAt().isAfter(tier.getStartsAt())) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_TIME_WINDOW_INVALID);
      }
      // A draft gets its sale window at the policy step, which rechecks the tiers then.
      boolean hasWindow = ticket.getSaleStartAt() != null && ticket.getSaleEndAt() != null;
      if (hasWindow
          && (tier.getStartsAt().isBefore(ticket.getSaleStartAt())
              || tier.getEndsAt().isAfter(ticket.getSaleEndAt()))) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW);
      }
      if (tier.getQuantity() != null) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_CONFIGURATION_INVALID);
      }
      validateTimeOverlap(tier, ticket);
    } else {
      if (tier.getQuantity() == null) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_CONFIGURATION_INVALID);
      }
      if (tier.getQuantity() > ticket.getTotalQuantity()) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL);
      }
      if (tier.getStartsAt() != null || tier.getEndsAt() != null) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_CONFIGURATION_INVALID);
      }
    }
  }

  /** Half-open windows may touch; an update must not conflict with its own persisted ID. */
  private void validateTimeOverlap(Event.PriceTier candidate, Event.TicketClass ticket) {
    for (Event.PriceTier other : tiers(ticket)) {
      if (other.getType() != PriceTierType.TIME
          || (candidate.getId() != null && candidate.getId().equals(other.getId()))) {
        continue;
      }
      if (candidate.getStartsAt().isBefore(other.getEndsAt())
          && other.getStartsAt().isBefore(candidate.getEndsAt())) {
        throw new EventException(ErrorCode.CATALOG_PRICE_TIER_TIME_OVERLAP);
      }
    }
  }
}
