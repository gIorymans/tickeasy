package com.tickeasy.analytics.model.dto.debt;

import java.time.Instant;
import java.util.UUID;

public record AdminDebtPaymentResponse(
    UUID id,
    UUID debtId,
    long amount,
    String currency,
    String bankTransRef,
    String proofFileKey,
    String proofUrl,
    Instant paidAt,
    String status,
    UUID submittedBy,
    UUID verifiedBy,
    Instant verifiedAt,
    String rejectedReason,
    Instant recordedAt,
    String note) {}
