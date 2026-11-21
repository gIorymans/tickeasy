package com.tickeasy.analytics.organizer.dto.settlement;

/**
 * Totals of a statement.
 *
 * @param settlementBalance {@code organizerReceivableAmount - organizerLiabilityAmount}; negative
 *     when the organizer owes the platform
 * @param orgNetAmount {@code max(settlementBalance, 0)}, the amount to pay out
 * @param debtAmount {@code max(-settlementBalance, 0)}
 */
public record StatementTotalsResponse(
    long grossAmount,
    long organizerReceivableAmount,
    long organizerLiabilityAmount,
    long settlementBalance,
    long orgNetAmount,
    long debtAmount,
    long paidAmount,
    long remainingPayoutAmount) {}
