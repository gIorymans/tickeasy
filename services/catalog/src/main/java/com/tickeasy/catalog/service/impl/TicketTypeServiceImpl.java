package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.service.TicketTypeService;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Draft ticket configuration is one embedded event document, updated under its revision guard. */
@Service
@RequiredArgsConstructor
public class TicketTypeServiceImpl implements TicketTypeService {
  private static final Set<String> TYPE_FIELDS =
      Set.of(
          "name",
          "price",
          "totalQuantity",
          "seatType",
          "zones",
          "maxPerOrder",
          "saleStartAt",
          "saleEndAt");
  private static final Set<String> TIER_FIELDS =
      Set.of("type", "price", "startsAt", "endsAt", "quantity");
  private final MongoTemplate mongo;
  private final EventServiceSupport support;

  /** Lists ticket types for an authorized event. */
  @Override
  public List<Event.TicketClass> list(String org, String eventId) {
    Event event = authorized(org, eventId, false);
    return event.getTicketClasses() == null ? List.of() : event.getTicketClasses();
  }

  /** Creates a ticket type with no price tiers. */
  @Override
  public Event.TicketClass create(String org, String eventId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    var ticket = new Event.TicketClass();
    ticket.setId(new ObjectId());
    ticket.setPriceTiers(new ArrayList<>());
    applyType(ticket, body, true, event);
    List<Event.TicketClass> classes = classes(event);
    classes.add(ticket);
    save(org, event, classes);
    return ticket;
  }

  /** Patches a ticket type while preserving its existing tiers. */
  @Override
  public Event.TicketClass patch(String org, String eventId, String ticketTypeId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    applyType(ticket, body, false, event);
    for (Event.PriceTier tier : tiers(ticket)) validateTier(tier, ticket);
    // A price or per-order limit change must not leave an unreachable or oversized group discount.
    if (ticket.getGroupDiscounts() != null
        && !ticket.getGroupDiscounts().stream()
            .allMatch(discount -> GroupDiscountServiceImpl.fits(ticket, discount))) typeInvalid();
    save(org, event, classes);
    return ticket;
  }

  /** Deletes a ticket type on an unapproved draft. */
  @Override
  public void delete(String org, String eventId, String ticketTypeId) {
    Event event = authorized(org, eventId, true);
    editable(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    classes.remove(ticket);
    save(org, event, classes);
  }

  /** Creates a price tier under an existing ticket type. */
  @Override
  public Event.PriceTier createTier(
      String org, String eventId, String ticketTypeId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    Event.PriceTier tier = new Event.PriceTier();
    tier.setId(new ObjectId());
    applyTier(tier, body, true, ticket);
    List<Event.PriceTier> tiers = tiers(ticket);
    tiers.add(tier);
    ticket.setPriceTiers(tiers);
    save(org, event, classes);
    return tier;
  }

  /** Patches an existing price tier. */
  @Override
  public Event.PriceTier patchTier(
      String org, String eventId, String ticketTypeId, String priceTierId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    Event.PriceTier tier = tier(ticket, priceTierId);
    applyTier(tier, body, false, ticket);
    save(org, event, classes);
    return tier;
  }

  /** Deletes an existing price tier. */
  @Override
  public void deleteTier(String org, String eventId, String ticketTypeId, String priceTierId) {
    Event event = authorized(org, eventId, true);
    editable(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, ticketTypeId);
    List<Event.PriceTier> tiers = tiers(ticket);
    tiers.remove(tier(ticket, priceTierId));
    ticket.setPriceTiers(tiers);
    save(org, event, classes);
  }

  private Event authorized(String org, String eventId, boolean write) {
    Event event = support.load(org, eventId);
    support.requireEvent(support.resolve(event.getOrgId()), event.getId(), write);
    return event;
  }

  private void editable(Event event) {
    if (event.getFirstApprovedAt() != null
        || event.getFeeLockedAt() != null
        || event.getStatus() == Event.Status.APPROVED
        || event.getStatus() == Event.Status.PUBLISHED
        || (event.getApproval() != null
            && event.getApproval().getStatus() == Event.ApprovalStatus.APPROVED))
      throw new EventException(ErrorCode.CATALOG_EVENT_REVIEW_REQUIRED);
    if (!Set.of(Event.Status.DRAFT, Event.Status.REJECTED).contains(event.getStatus()))
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
  }

  private List<Event.TicketClass> classes(Event event) {
    return new ArrayList<>(event.getTicketClasses() == null ? List.of() : event.getTicketClasses());
  }

  private List<Event.PriceTier> tiers(Event.TicketClass ticket) {
    return new ArrayList<>(ticket.getPriceTiers() == null ? List.of() : ticket.getPriceTiers());
  }

  private Event.TicketClass ticket(List<Event.TicketClass> classes, String value) {
    ObjectId id = id(value, ErrorCode.CATALOG_TICKET_TYPE_ID_INVALID);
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

  private ObjectId id(String value, ErrorCode code) {
    if (value == null || !ObjectId.isValid(value)) throw new EventException(code);
    return new ObjectId(value);
  }

  private void save(String org, Event event, List<Event.TicketClass> classes) {
    Long min = classes.stream().map(Event.TicketClass::getPrice).min(Long::compareTo).orElse(0L);
    Long max = classes.stream().map(Event.TicketClass::getPrice).max(Long::compareTo).orElse(0L);
    try {
      if (mongo
              .updateFirst(
                  Query.query(support.guard(org, event)),
                  new Update()
                      .set("ticketClasses", classes)
                      .set("minPrice", min)
                      .set("maxPrice", max)
                      .set("updatedAt", Instant.now())
                      .inc("revision", 1L),
                  Event.class)
              .getModifiedCount()
          != 1) throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    } catch (TransientDataAccessException exception) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }
  }

  private void applyType(Event.TicketClass ticket, JsonNode body, boolean create, Event event) {
    fields(body, TYPE_FIELDS, create, ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID);
    if (body.has("name")) {
      JsonNode node = body.get("name");
      if (!node.isObject()
          || node.size() != 2
          || !text(node.get("vi"))
          || !text(node.get("en"))
          || node.get("vi").textValue().length() > 255
          || node.get("en").textValue().length() > 255) typeInvalid();
      ticket.setName(
          new Category.LocalizedString(
              node.get("vi").textValue().trim(), node.get("en").textValue().trim()));
    }
    if (body.has("price"))
      ticket.setPrice(naturalLong(body.get("price"), ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID));
    if (body.has("totalQuantity"))
      ticket.setTotalQuantity(
          positiveInt(body.get("totalQuantity"), ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID));
    if (body.has("maxPerOrder"))
      ticket.setMaxPerOrder(
          positiveInt(body.get("maxPerOrder"), ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID));
    if (body.has("seatType")) {
      try {
        ticket.setSeatType(Event.SeatType.valueOf(body.get("seatType").textValue()));
      } catch (RuntimeException exception) {
        typeInvalid();
      }
    }
    if (body.has("zones")) {
      JsonNode zones = body.get("zones");
      if (!zones.isArray() || zones.isEmpty()) typeInvalid();
      List<String> values = new ArrayList<>();
      zones.forEach(
          zone -> {
            if (!text(zone) || zone.textValue().length() > 64) typeInvalid();
            values.add(zone.textValue());
          });
      if (new HashSet<>(values).size() != values.size()) typeInvalid();
      ticket.setZones(values);
    }
    if (body.has("saleStartAt"))
      ticket.setSaleStartAt(
          time(body.get("saleStartAt"), ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID));
    if (body.has("saleEndAt"))
      ticket.setSaleEndAt(time(body.get("saleEndAt"), ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID));
    if (ticket.getName() == null
        || ticket.getPrice() == null
        || ticket.getTotalQuantity() == null
        || ticket.getMaxPerOrder() == null
        || ticket.getMaxPerOrder() > ticket.getTotalQuantity()
        || ticket.getSeatType() == null
        || ticket.getZones() == null
        || ticket.getZones().isEmpty()
        || ticket.getSaleStartAt() == null
        || ticket.getSaleEndAt() == null
        || !ticket.getSaleEndAt().isAfter(ticket.getSaleStartAt())) typeInvalid();
    if (event.getSaleStartAt() != null && ticket.getSaleStartAt().isBefore(event.getSaleStartAt()))
      typeInvalid();
    if (event.getSaleEndAt() != null && ticket.getSaleEndAt().isAfter(event.getSaleEndAt()))
      typeInvalid();
    if (event.getSeatMapTemplateId() != null) {
      SeatMap map = mongo.findById(event.getSeatMapTemplateId(), SeatMap.class);
      if (map == null || map.getZones() == null) typeInvalid();
      for (String zoneId : ticket.getZones()) {
        SeatMap.Zone zone =
            map.getZones().stream()
                .filter(item -> zoneId.equals(item.getId()))
                .findFirst()
                .orElse(null);
        if (zone == null
            || zone.getType()
                != (ticket.getSeatType() == Event.SeatType.GA
                    ? SeatMap.Zone.Type.GA
                    : SeatMap.Zone.Type.SEATED)) typeInvalid();
      }
      if (ticket.getSeatType() == Event.SeatType.GA) {
        long available =
            map.getZones().stream()
                .filter(item -> ticket.getZones().contains(item.getId()))
                .mapToLong(item -> item.getCapacity() == null ? 0 : item.getCapacity())
                .sum();
        if (ticket.getTotalQuantity() > available) typeInvalid();
      }
    }
  }

  private void applyTier(
      Event.PriceTier tier, JsonNode body, boolean create, Event.TicketClass ticket) {
    fields(body, TIER_FIELDS, create, ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID);
    if (body.has("type")) {
      try {
        tier.setType(Event.PriceTier.Type.valueOf(body.get("type").textValue()));
      } catch (RuntimeException exception) {
        tierInvalid();
      }
    }
    if (body.has("price"))
      tier.setPrice(naturalLong(body.get("price"), ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID));
    if (body.has("startsAt"))
      tier.setStartsAt(time(body.get("startsAt"), ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID));
    if (body.has("endsAt"))
      tier.setEndsAt(time(body.get("endsAt"), ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID));
    if (body.has("quantity"))
      tier.setQuantity(
          positiveInt(body.get("quantity"), ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID));
    validateTier(tier, ticket);
  }

  private void validateTier(Event.PriceTier tier, Event.TicketClass ticket) {
    if (tier.getType() == null || tier.getPrice() == null || tier.getPrice() >= ticket.getPrice())
      tierInvalid();
    if (tier.getType() == Event.PriceTier.Type.TIME) {
      if (tier.getStartsAt() == null
          || tier.getEndsAt() == null
          || !tier.getEndsAt().isAfter(tier.getStartsAt())
          || tier.getStartsAt().isBefore(ticket.getSaleStartAt())
          || tier.getEndsAt().isAfter(ticket.getSaleEndAt())
          || tier.getQuantity() != null) tierInvalid();
    } else if (tier.getQuantity() == null
        || tier.getQuantity() > ticket.getTotalQuantity()
        || tier.getStartsAt() != null
        || tier.getEndsAt() != null) tierInvalid();
  }

  private void fields(JsonNode body, Set<String> allowed, boolean create, ErrorCode code) {
    if (body == null || !body.isObject() || body.isEmpty()) throw new EventException(code);
    body.fieldNames()
        .forEachRemaining(
            field -> {
              if (!allowed.contains(field)) throw new EventException(code);
            });
    if (create && !allowed.stream().allMatch(body::has)) {
      if (code == ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID
          || !Set.of("type", "price").stream().allMatch(body::has)) throw new EventException(code);
    }
  }

  private boolean text(JsonNode node) {
    return node != null && node.isTextual() && !node.textValue().isBlank();
  }

  private Long naturalLong(JsonNode node, ErrorCode code) {
    if (node == null
        || !node.isIntegralNumber()
        || !node.canConvertToLong()
        || node.longValue() < 0) throw new EventException(code);
    return node.longValue();
  }

  private Integer positiveInt(JsonNode node, ErrorCode code) {
    if (node == null || !node.isIntegralNumber() || !node.canConvertToInt() || node.intValue() <= 0)
      throw new EventException(code);
    return node.intValue();
  }

  private Instant time(JsonNode node, ErrorCode code) {
    if (!text(node)) throw new EventException(code);
    try {
      return Instant.parse(node.textValue());
    } catch (DateTimeParseException exception) {
      throw new EventException(code);
    }
  }

  private void typeInvalid() {
    throw new EventException(ErrorCode.CATALOG_TICKET_TYPE_INPUT_INVALID);
  }

  private void tierInvalid() {
    throw new EventException(ErrorCode.CATALOG_PRICE_TIER_INPUT_INVALID);
  }
}
