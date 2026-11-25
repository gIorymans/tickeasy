package com.tickeasy.ticketing.model.dto.event;

import java.time.Instant;

/**
 * Payload of {@code TICKET_CHECKED_IN} v1 matching {@code
 * libs/tickeasy-contracts/event-contracts/schemas/ticket/ticket-checked-in.v1.schema.json}.
 */
public record TicketCheckedInPayload(
    String scanId,
    String ticketId,
    String orderId,
    String catalogEventId,
    String sessionId,
    String staffAccountId,
    String method,
    Instant scannedAt,
    boolean syncedFromOffline,
    String syncBatchId) {}
