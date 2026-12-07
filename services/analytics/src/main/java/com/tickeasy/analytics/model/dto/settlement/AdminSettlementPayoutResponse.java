package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementPayoutResponse(
    UUID id,
    UUID settlementId,
    long amount,
    String currency,
    String bankCode,
    String bankAccountHolder,
    String bankTransRef,
    String proofFileKey,
    /** Short-lived download link for the proof, or null when there is none. */
    String proofUrl,
    Instant paidAt,
    UUID recordedBy,
    Instant recordedAt,
    String note) {}
