package com.tickeasy.analytics.organizer.dto.settlement;

import java.time.Instant;
import java.util.UUID;

/** One statement item; session and ticket class fields are null for event-wide items. */
public record StatementLineResponse(
    String itemType,
    UUID sessionId,
    String sessionName,
    Instant sessionStartAt,
    UUID ticketClassId,
    String ticketClassName,
    Integer quantity,
    Long unitPrice,
    long amount,
    String description) {}
