package com.tickeasy.analytics.organizer.dto.debt;

import java.time.Instant;
import java.util.UUID;

/**
 * An organizer debt. Amounts are in the smallest unit of {@code currency}.
 *
 * @param paidAmount sum of the verified payments
 * @param remainingAmount {@code amount - paidAmount}, never negative
 * @param settledAt null until the debt is paid
 */
public record DebtSummaryResponse(
    UUID id,
    UUID settlementId,
    UUID eventId,
    long amount,
    String currency,
    String reason,
    String status,
    long paidAmount,
    long remainingAmount,
    Instant createdAt,
    Instant settledAt) {}
