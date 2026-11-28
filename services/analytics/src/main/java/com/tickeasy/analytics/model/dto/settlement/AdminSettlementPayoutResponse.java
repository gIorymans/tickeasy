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
    Instant paidAt,
    UUID recordedBy,
    Instant recordedAt,
    String note) {}
