package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.model.dto.event.PatchGroupDiscountRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.GroupDiscountMapper;
import com.tickeasy.catalog.service.GroupDiscountService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.exception.ErrorCode;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;

/** Group discounts are embedded in their ticket type and written under the event revision guard. */
@Service
@RequiredArgsConstructor
public class GroupDiscountServiceImpl implements GroupDiscountService {
  private static final ErrorCode INVALID = ErrorCode.CATALOG_GROUP_DISCOUNT_INPUT_INVALID;
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final GuardedEventWriter writer;
  private final GroupDiscountMapper mapper;

  /** Lists group discounts in ticket type order. */
  @Override
  public List<GroupDiscountResponse> list(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    List<GroupDiscountResponse> result = new ArrayList<>();
    for (Event.TicketClass ticket : classes(event)) {
      for (Event.GroupDiscount discount : discounts(ticket)) {
        result.add(mapper.toResponse(ticket.getId().toHexString(), discount));
      }
    }
    return result;
  }

  /** Creates the ticket type group discount; a second one is a conflict. */
  @Override
  public GroupDiscountResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateGroupDiscountRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = ticket(classes, request.getTicketTypeId());
    Event.GroupDiscount discount = mapper.toEntity(request);
    validateFits(ticket, discount);
    // Validate the body first so invalid input is 400 even when a discount already exists.
    if (!discounts(ticket).isEmpty())
      throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFLICT);
    List<Event.GroupDiscount> list = discounts(ticket);
    list.add(discount);
    ticket.setGroupDiscounts(list);
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(ticket.getId().toHexString(), discount);
  }

  /** Updates supplied fields; a new ticket type must not already have a group discount. */
  @Override
  public GroupDiscountResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String groupDiscountId,
      PatchGroupDiscountRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    ObjectId id = JsonInput.objectId(groupDiscountId, ErrorCode.CATALOG_GROUP_DISCOUNT_ID_INVALID);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = owner(classes, id);
    Event.GroupDiscount discount = discount(ticket, id);
    apply(discount, request);
    Event.TicketClass target =
        request.getSuppliedFields().contains("ticketTypeId")
            ? ticket(classes, request.getTicketTypeId())
            : ticket;
    validateFits(target, discount);
    if (target != ticket) {
      if (!discounts(target).isEmpty()) {
        throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFLICT);
      }
      List<Event.GroupDiscount> remaining = discounts(ticket);
      remaining.remove(discount);
      ticket.setGroupDiscounts(remaining);
      List<Event.GroupDiscount> moved = discounts(target);
      moved.add(discount);
      target.setGroupDiscounts(moved);
    }
    writer.updateTicketClasses(event, classes);
    return mapper.toResponse(target.getId().toHexString(), discount);
  }

  /** Removes a group discount from its ticket type. */
  @Override
  public void delete(UUID organizationId, UUID actorId, UUID eventId, String groupDiscountId) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    ObjectId id = JsonInput.objectId(groupDiscountId, ErrorCode.CATALOG_GROUP_DISCOUNT_ID_INVALID);
    List<Event.TicketClass> classes = classes(event);
    Event.TicketClass ticket = owner(classes, id);
    List<Event.GroupDiscount> list = discounts(ticket);
    list.remove(discount(ticket, id));
    ticket.setGroupDiscounts(list);
    writer.updateTicketClasses(event, classes);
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
    if (discount.getDiscountType() == DiscountType.PERCENTAGE) return true;
    if (ticket.getPrice() == null || discount.getDiscountAmount() == null) {
      return false;
    }
    BigInteger price = BigInteger.valueOf(ticket.getPrice());
    BigInteger quantity = BigInteger.valueOf(discount.getMinQuantity());
    BigInteger orderValue = price.multiply(quantity);
    BigInteger discountAmount = BigInteger.valueOf(discount.getDiscountAmount());
    return discountAmount.compareTo(orderValue) < 0;
  }

  private void validateFits(Event.TicketClass ticket, Event.GroupDiscount discount) {
    if (discount.getMinQuantity() > ticket.getMaxPerOrder()) {
      throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT);
    }
    if (discount.getDiscountType() == DiscountType.FIXED_AMOUNT && !fits(ticket, discount)) {
      throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE);
    }
  }

  private void apply(Event.GroupDiscount target, PatchGroupDiscountRequest request) {
    var fields = request.getSuppliedFields();
    if (fields.contains("minQuantity")) target.setMinQuantity(request.getMinQuantity());
    DiscountType type =
        fields.contains("discountType")
            ? DiscountType.valueOf(request.getDiscountType())
            : target.getDiscountType();
    if (type != target.getDiscountType()) {
      // A type switch must not keep the previous type's value.
      target.setDiscountType(type);
      target.setDiscountRateBp(null);
      target.setDiscountAmount(null);
    }
    if (type == DiscountType.PERCENTAGE) {
      if (fields.contains("discountAmount"))
        throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID);
      if (fields.contains("discountRateBp")) target.setDiscountRateBp(request.getDiscountRateBp());
      if (target.getDiscountRateBp() == null)
        throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID);
    } else {
      if (fields.contains("discountRateBp"))
        throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID);
      if (fields.contains("discountAmount")) target.setDiscountAmount(request.getDiscountAmount());
      if (target.getDiscountAmount() == null)
        throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID);
    }
  }

  private List<Event.TicketClass> classes(Event event) {
    return new ArrayList<>(event.getTicketClasses() == null ? List.of() : event.getTicketClasses());
  }

  private List<Event.GroupDiscount> discounts(Event.TicketClass ticket) {
    return new ArrayList<>(
        ticket.getGroupDiscounts() == null ? List.of() : ticket.getGroupDiscounts());
  }

  private Event.TicketClass ticket(List<Event.TicketClass> classes, String value) {
    ObjectId id = new ObjectId(value);
    return classes.stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_TICKET_TYPE_NOT_FOUND));
  }

  private Event.TicketClass owner(List<Event.TicketClass> classes, ObjectId id) {
    for (Event.TicketClass ticket : classes) {
      for (Event.GroupDiscount discount : discounts(ticket)) {
        if (id.equals(discount.getId())) {
          return ticket;
        }
      }
    }
    throw new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_NOT_FOUND);
  }

  private Event.GroupDiscount discount(Event.TicketClass ticket, ObjectId id) {
    return ticket.getGroupDiscounts().stream()
        .filter(item -> id.equals(item.getId()))
        .findFirst()
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_GROUP_DISCOUNT_NOT_FOUND));
  }
}
