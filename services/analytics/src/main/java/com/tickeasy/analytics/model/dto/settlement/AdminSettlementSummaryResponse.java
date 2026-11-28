package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementSummaryResponse(
    UUID id,
    UUID eventId,
    UUID orgId,
    String status,
    String currency,
    long grossAmount,
    long orgNetAmount,
    long debtAmount,
    long paidAmount,
    long remainingPayoutAmount,
    long activeHoldCount,
    Instant calculatedAt,
    Instant approvedAt,
    Instant payoutDueAt,
    Instant createdAt) {}
