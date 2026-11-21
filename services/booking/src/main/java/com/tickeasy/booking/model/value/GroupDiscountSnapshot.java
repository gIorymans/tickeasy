package com.tickeasy.booking.model.value;

import com.tickeasy.common.enums.DiscountType;

/** Automatic discount for orders reaching a minimum quantity of one ticket type. */
public record GroupDiscountSnapshot(
    String groupDiscountId,
    int minQuantity,
    DiscountType discountType,
    Integer discountRateBp,
    Long discountAmount) {}
