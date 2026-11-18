package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.UserRole;
import java.time.Instant;
import java.util.UUID;

/** Represents the sales pause state of an event after pausing or resuming ticket sales. */
public record SalesPauseStateResponse(
    String eventId,
    EventStatus status,
    boolean isSalePaused,
    UUID pausedBy,
    UserRole pausedByRole,
    String pauseReason,
    Instant pausedAt,
    Long revision) {}
