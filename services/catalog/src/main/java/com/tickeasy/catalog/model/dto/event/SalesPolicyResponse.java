package com.tickeasy.catalog.model.dto.event;

/** Sales controls of an event; a null account limit means the platform default applies. */
public record SalesPolicyResponse(
    Integer maxTicketsPerAccount, boolean waitingRoomEnabled, boolean recipientIdentityRequired) {}
