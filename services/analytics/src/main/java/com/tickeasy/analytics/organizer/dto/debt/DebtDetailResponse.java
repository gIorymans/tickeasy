package com.tickeasy.analytics.organizer.dto.debt;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * A debt with every payment submitted for it, newest first.
 *
 * @param paidAmount sum of the verified payments
 * @param remainingAmount {@code amount - paidAmount}, never negative
 */
public record DebtDetailResponse(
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
    Instant settledAt,
    List<DebtPaymentResponse> payments) {}
