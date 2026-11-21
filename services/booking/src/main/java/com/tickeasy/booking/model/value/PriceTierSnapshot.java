package com.tickeasy.booking.model.value;

import com.tickeasy.common.enums.PriceTierType;
import java.time.Instant;

/** Early bird price of a ticket type, limited by a time window or a quantity of tickets. */
public record PriceTierSnapshot(
    String priceTierId,
    PriceTierType type,
    long price,
    Instant startsAt,
    Instant endsAt,
    Integer quantity) {}
