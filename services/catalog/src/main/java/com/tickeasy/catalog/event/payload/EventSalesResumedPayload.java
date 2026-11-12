package com.tickeasy.catalog.event.payload;

import com.tickeasy.common.enums.UserRole;
import java.time.Instant;
import java.util.UUID;

public record EventSalesResumedPayload(
    UUID eventId, UUID orgId, UUID resumedBy, UserRole resumedByRole, Instant resumedAt) {}
