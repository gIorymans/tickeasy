package com.tickeasy.analytics.organizer.dto.settlement;

import com.tickeasy.analytics.organizer.dto.debt.DebtSummaryResponse;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Line-by-line statement of a settlement in a fixed item order.
 *
 * @param lines positive amounts are received by the organizer, negative ones are deducted
 * @param debt null when the settlement left no debt
 */
public record SettlementStatementResponse(
    UUID settlementId,
    UUID eventId,
    String status,
    String currency,
    Instant calculatedAt,
    Instant approvedAt,
    Instant payoutDueAt,
    Instant lastSessionEndsAt,
    List<StatementLineResponse> lines,
    StatementTotalsResponse totals,
    List<SettlementPayoutResponse> payouts,
    DebtSummaryResponse debt) {}
