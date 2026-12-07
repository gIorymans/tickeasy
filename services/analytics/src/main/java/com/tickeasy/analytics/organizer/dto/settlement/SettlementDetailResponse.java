package com.tickeasy.analytics.organizer.dto.settlement;

import com.tickeasy.analytics.organizer.dto.debt.DebtSummaryResponse;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Settlement figures, holds, payouts and remaining debt for the organizer. Amounts are in the
 * smallest unit of {@code currency}.
 *
 * @param remainingPayoutAmount {@code orgNetAmount - paidAmount}, never negative
 * @param activeHolds reasons keeping the settlement ON_HOLD; empty otherwise
 * @param debt null when the settlement left no debt
 */
public record SettlementDetailResponse(
    UUID id,
    UUID eventId,
    String status,
    String currency,
    long grossAmount,
    long discountAmount,
    long organizerDiscountAmount,
    long platformDiscountAmount,
    long platformSubsidyAmount,
    long platformFeeAmount,
    long gatewayFeeAmount,
    long refundedAmount,
    long organizerReceivableAmount,
    long organizerLiabilityAmount,
    long orgNetAmount,
    long debtAmount,
    long paidAmount,
    long remainingPayoutAmount,
    Instant calculatedAt,
    Instant approvedAt,
    Instant payoutDueAt,
    Instant lastSessionEndsAt,
    Instant createdAt,
    List<SettlementHoldResponse> activeHolds,
    List<SettlementPayoutResponse> payouts,
    DebtSummaryResponse debt) {}
