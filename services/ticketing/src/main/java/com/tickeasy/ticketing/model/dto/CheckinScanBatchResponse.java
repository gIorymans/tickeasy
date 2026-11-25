package com.tickeasy.ticketing.model.dto;

import java.util.List;

/** Response payload of {@code POST /api/v1/checkin-scan-batches}. */
public record CheckinScanBatchResponse(
    String syncBatchId, boolean accessRevoked, List<SyncedScanResult> results) {}
