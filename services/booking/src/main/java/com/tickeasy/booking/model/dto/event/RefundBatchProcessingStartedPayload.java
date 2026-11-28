package com.tickeasy.booking.model.dto.event;

import java.time.Instant;
import java.util.UUID;

public record RefundBatchProcessingStartedPayload(
    UUID refundBatchId,
    UUID refundRequestId,
    UUID catalogEventId,
    UUID orgId,
    int totalItems,
    Instant startedAt) {}
