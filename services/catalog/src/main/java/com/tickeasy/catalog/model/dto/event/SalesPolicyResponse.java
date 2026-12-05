package com.tickeasy.catalog.model.dto.event;

import java.time.Instant;

/**
 * Sales controls of an event; a null account limit means the platform limit applies, which is also
 * the highest value the event may set.
 */
public record SalesPolicyResponse(
    Integer maxTicketsPerAccount,
    boolean waitingRoomEnabled,
    boolean recipientIdentityRequired,
    Instant saleStartAt,
    Instant saleEndAt,
    int platformMaxTicketsPerAccount) {}
