package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementLineResponse(
    UUID id,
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
