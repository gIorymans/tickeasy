package com.tickeasy.catalog.event.payload;

import com.tickeasy.common.enums.UserRole;
import java.time.Instant;
import java.util.UUID;

public record EventSalesPausedPayload(
    UUID eventId,
    UUID orgId,
    UUID pausedBy,
    UserRole pausedByRole,
    String reason,
    Instant pausedAt) {}
