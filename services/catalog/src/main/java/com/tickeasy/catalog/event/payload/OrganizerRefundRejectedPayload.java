package com.tickeasy.catalog.event.payload;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * ORGANIZER_REFUND_REJECTED: Analytics releases the hold of {@code refundRequestId}. Paused
 * sessions stay paused until the organizer resumes sales.
 */
public record OrganizerRefundRejectedPayload(
    UUID refundRequestId,
    UUID orgId,
    UUID catalogEventId,
    List<String> sessionIds,
    UUID rejectedBy,
    String reason,
    Instant rejectedAt) {}
