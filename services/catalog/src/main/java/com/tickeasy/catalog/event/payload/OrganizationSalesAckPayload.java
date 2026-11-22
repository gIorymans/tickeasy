package com.tickeasy.catalog.event.payload;

import java.util.UUID;

/** Answer to the organization suspension saga: ORGANIZATION_SALES_PAUSED or _RESUMED. */
public record OrganizationSalesAckPayload(
    UUID organizationId, UUID suspensionId, int affectedEventCount) {}
