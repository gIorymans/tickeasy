package com.tickeasy.analytics.organizer.dto.settlement;

import java.time.Instant;
import java.util.UUID;

/**
 * An active reason keeping the settlement ON_HOLD.
 *
 * @param referenceId the organizer's refund request when {@code reasonType} is REFUND_REQUEST
 */
public record SettlementHoldResponse(String reasonType, UUID referenceId, Instant createdAt) {}
