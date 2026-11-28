package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundBatchActionRequiredPayload(
    UUID refundBatchId,
    UUID refundRequestId,
    UUID catalogEventId,
    UUID orgId,
    int actionRequiredItems,
    Instant occurredAt) {}
