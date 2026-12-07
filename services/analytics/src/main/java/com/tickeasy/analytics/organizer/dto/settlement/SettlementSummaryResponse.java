package com.tickeasy.analytics.organizer.dto.settlement;

import java.time.Instant;
import java.util.UUID;

/**
 * One settlement in the organizer's list. Amounts are in the smallest unit of {@code currency}.
 *
 * @param orgNetAmount amount to pay out to the organizer after offsetting same-event obligations
 * @param paidAmount sum of the payouts already transferred
 * @param approvedAt null until approved, and again after an approval is revoked
 */
public record SettlementSummaryResponse(
    UUID id,
    UUID eventId,
    String status,
    String currency,
    long grossAmount,
    long orgNetAmount,
    long debtAmount,
    long paidAmount,
    Instant calculatedAt,
    Instant approvedAt,
    Instant payoutDueAt,
    Instant lastSessionEndsAt,
    Instant createdAt) {}
