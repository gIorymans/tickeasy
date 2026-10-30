package com.tickeasy.catalog.model.dto.event;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/** Replaces all buyer-facing sales controls of an event. */
public record UpdateSalesPolicyRequest(
    @Min(value = 2, message = "CATALOG_SALES_POLICY_MAX_TICKETS_INVALID")
        @Max(value = 4, message = "CATALOG_SALES_POLICY_MAX_TICKETS_INVALID")
        Integer maxTicketsPerAccount,
    @NotNull(message = "CATALOG_SALES_POLICY_WAITING_ROOM_REQUIRED") Boolean waitingRoomEnabled,
    @NotNull(message = "CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED")
        Boolean recipientIdentityRequired) {}
