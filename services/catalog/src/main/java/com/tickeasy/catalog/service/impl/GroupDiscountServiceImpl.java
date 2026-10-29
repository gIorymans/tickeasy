package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.service.GroupDiscountService;
import com.tickeasy.common.exception.ErrorCode;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Group discounts are embedded in their ticket type and written under the event revision guard. */
@Service
@RequiredArgsConstructor
public class GroupDiscountServiceImpl implements GroupDiscountService {
  private static final ErrorCode INVALID = ErrorCode.CATALOG_GROUP_DISCOUNT_INPUT_INVALID;
  private static final Set<String> CREATE_FIELDS =
      Set.of("ticketTypeId", "minQuantity", "discountType", "discountRateBp", "discountAmount");
  private static final Set<String> PATCH_FIELDS =
      Set.of("minQuantity", "discountType", "discountRateBp", "discountAmount");
  private static final int MAX_RATE_BP = 9999;
  private final EventServiceSupport support;

  /** Lists group discounts in ticket type order. */
  @Override
  public List<GroupDiscountResponse> list(String org, String eventId) {
    Event event = support.authorized(org, eventId, false);
    List<GroupDiscountResponse> result = new ArrayList<>();
    for (Event.TicketClass ticket : classes(event)) {
      for (Event.GroupDiscount discount : discounts(ticket)) {
        result.add(GroupDiscountResponse.from(ticket.getId().toHexString(), discount));
      }
    }
    return result;
  }

  /** Creates the ticket type group discount; a second one is a conflict. */
  @Override
  public GroupDiscountResponse create(String org, String eventId, JsonNode body) {
    Event event = support.authorized(org, eventId, true);
    support.requireNeverApproved(event);
    JsonInput.object(body, CREATE_FIELDS, INVALID);
    if (!body.has("ticketTypeId") || !body.has("minQuantity") || !body.has("discountType"))
      throw new EventException(INVALID);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, body.get("ticketTypeId"));
    Event.GroupDiscount discount = new Event.GroupDiscount();
    discount.setId(new ObjectId());
    apply(discount, body);
    if (!fits(ticket, discount)) throw new EventException(INVALID);
    // Validate the body first so invalid input is 400 even when a discount already exists.
    if (!discounts(ticket).isEmpty())
      throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFLICT);
    List<Event.GroupDiscount> list = discounts(ticket);
    list.add(discount);
    ticket.setGroupDiscounts(list);
    save(org, event, classes);
    return GroupDiscountResponse.from(ticket.getId().toHexString(), discount);
  }

  /** Updates supplied fields; the owning ticket type cannot change. */
  @Override
  public GroupDiscountResponse patch(
      String org, String eventId, String groupDiscountId, JsonNode body) {
    Event event = support.authorized(org, eventId, true);
    support.requireNeverApproved(event);
    ObjectId id = JsonInput.objectId(groupDiscountId, ErrorCode.CATALOG_GROUP_DISCOUNT_ID_INVALID);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = owner(classes, id);
    Event.GroupDiscount discount = discount(ticket, id);
    JsonInput.object(body, PATCH_FIELDS, INVALID);
    apply(discount, body);
    if (!fits(ticket, discount)) throw new EventException(INVALID);
    save(org, event, classes);
    return GroupDiscountResponse.from(ticket.getId().toHexString(), discount);
  }

  /** Removes a group discount from its ticket type. */
  @Override
  public void delete(String org, String eventId, String groupDiscountId) {
    Event event = support.authorized(org, eventId, true);
    support.requireNeverApproved(event);
    ObjectId id = JsonInput.objectId(groupDiscountId, ErrorCode.CATALOG_GROUP_DISCOUNT_ID_INVALID);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = owner(classes, id);
    List<Event.GroupDiscount> list = discounts(ticket);
    list.remove(discount(ticket, id));
    ticket.setGroupDiscounts(list);
    save(org, event, classes);
  }

  /**
   * Checks that a discount can still be reached and never exceeds the order value: the quantity
   * must fit {@code maxPerOrder} and a fixed amount must stay below the list price of that
   * quantity.
   */
  static boolean fits(Event.TicketClass ticket, Event.GroupDiscount discount) {
    if (discount.getMinQuantity() == null
        || ticket.getMaxPerOrder() == null
        || discount.getMinQuantity() > ticket.getMaxPerOrder()) return false;
    if (discount.getDiscountType() == Event.GroupDiscount.Type.PERCENTAGE) return true;
    return ticket.getPrice() != null
        && discount.getDiscountAmount() != null
        && BigInteger.valueOf(discount.getDiscountAmount())
                .compareTo(
                    BigInteger.valueOf(ticket.getPrice())
                        .multiply(BigInteger.valueOf(discount.getMinQuantity())))
            < 0;
  }

  private void apply(Event.GroupDiscount target, JsonNode body) {
    if (body.has("minQuantity"))
      target.setMinQuantity(
          (int) JsonInput.integer(body.get("minQuantity"), 2, Integer.MAX_VALUE, INVALID));
    Event.GroupDiscount.Type type = target.getDiscountType();
    if (body.has("discountType")) {
      try {
        type = Event.GroupDiscount.Type.valueOf(body.get("discountType").textValue());
      } catch (RuntimeException exception) {
        throw new EventException(INVALID);
      }
    }
    if (type == null) throw new EventException(INVALID);
    if (type != target.getDiscountType()) {
      // A type switch must not keep the previous type's value.
      target.setDiscountType(type);
      target.setDiscountRateBp(null);
      target.setDiscountAmount(null);
    }
    if (type == Event.GroupDiscount.Type.PERCENTAGE) {
      if (body.has("discountAmount")) throw new EventException(INVALID);
      if (body.has("discountRateBp"))
        target.setDiscountRateBp(
            (int) JsonInput.integer(body.get("discountRateBp"), 1, MAX_RATE_BP, INVALID));
      if (target.getDiscountRateBp() == null) throw new EventException(INVALID);
    } else {
      if (body.has("discountRateBp")) throw new EventException(INVALID);
      if (body.has("discountAmount"))
        target.setDiscountAmount(
            JsonInput.integer(body.get("discountAmount"), 1, Long.MAX_VALUE, INVALID));
      if (target.getDiscountAmount() == null) throw new EventException(INVALID);
    }
  }

  private List<Event.TicketClass> classes(Event event) {
    return new ArrayList<>(event.getTicketClasses() == null ? List.of() : event.getTicketClasses());
  }

  private List<Event.GroupDiscount> discounts(Event.TicketClass ticket) {
    return new ArrayList<>(
        ticket.getGroupDiscounts() == null ? List.of() : ticket.getGroupDiscounts());
  }

  private Event.TicketClass ticket(List<Event.TicketClass> classes, JsonNode value) {
    if (value == null || !value.isTextual() || !ObjectId.isValid(value.textValue()))
      throw new EventException(INVALID);
    ObjectId id = new ObjectId(value.textValue());
    return classes.stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_TICKET_TYPE_NOT_FOUND));
  }

  private Event.TicketClass owner(List<Event.TicketClass> classes, ObjectId id) {
    return classes.stream()
        .filter(item -> discounts(item).stream().anyMatch(value -> id.equals(value.getId())))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_NOT_FOUND));
  }

  private Event.GroupDiscount discount(Event.TicketClass ticket, ObjectId id) {
    return ticket.getGroupDiscounts().stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_NOT_FOUND));
  }

  private void save(String org, Event event, List<Event.TicketClass> classes) {
    support.update(org, event, new Update().set("ticketClasses", classes));
  }
}
