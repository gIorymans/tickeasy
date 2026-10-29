package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event;

/** Stable JSON shape for a group discount; exactly one of the rate or amount is non-null. */
public record GroupDiscountResponse(
    String id,
    String ticketTypeId,
    Integer minQuantity,
    Event.GroupDiscount.Type discountType,
    Integer discountRateBp,
    Long discountAmount,
    String currency) {
  /** Converts the embedded Mongo model owned by the given ticket type. */
  public static GroupDiscountResponse from(String ticketTypeId, Event.GroupDiscount value) {
    return new GroupDiscountResponse(
        value.getId().toHexString(),
        ticketTypeId,
        value.getMinQuantity(),
        value.getDiscountType(),
        value.getDiscountRateBp(),
        value.getDiscountAmount(),
        "VND");
  }
}
