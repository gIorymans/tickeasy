package com.tickeasy.analytics.organizer.dto.debt;

import java.time.Instant;
import java.util.UUID;

/**
 * A transfer the organizer submitted for a debt. It reduces the debt only once VERIFIED.
 *
 * @param rejectedReason set only when REJECTED
 */
public record DebtPaymentResponse(
    UUID id,
    UUID debtId,
    long amount,
    String currency,
    String bankTransRef,
    Instant paidAt,
    String status,
    String rejectedReason,
    String note,
    Instant recordedAt,
    Instant verifiedAt) {}
