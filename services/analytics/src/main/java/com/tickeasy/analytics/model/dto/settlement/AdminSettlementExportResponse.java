package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementExportResponse(
    UUID exportId,
    String status,
    String fileName,
    int rowCount,
    String downloadUrl,
    Instant createdAt,
    Instant completedAt) {}
