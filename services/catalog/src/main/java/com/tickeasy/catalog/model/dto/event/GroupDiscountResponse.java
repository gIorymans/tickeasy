package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.DiscountType;

/** Stable JSON shape for a group discount; exactly one of the rate or amount is non-null. */
public record GroupDiscountResponse(
    String id,
    String ticketTypeId,
    Integer minQuantity,
    DiscountType discountType,
    Integer discountRateBp,
    Long discountAmount,
    String currency) {}
