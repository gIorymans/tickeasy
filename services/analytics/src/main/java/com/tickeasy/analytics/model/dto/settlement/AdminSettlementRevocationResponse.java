package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementRevocationResponse(
    UUID id,
    UUID approvedBy,
    Instant approvedAt,
    Instant revokedAt,
    String revokeReason,
    UUID refundRequestId) {}
