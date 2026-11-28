package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementHoldResponse(
    UUID id,
    UUID settlementId,
    String reasonType,
    UUID referenceId,
    String status,
    String note,
    UUID createdBy,
    Instant createdAt,
    Instant releasedAt) {}
