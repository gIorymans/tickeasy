package com.tickeasy.ticketing.model.dto;

import java.time.Instant;

/** Per-scan server reconciliation result returned in {@link CheckinScanBatchResponse}. */
public record SyncedScanResult(String scanId, CheckinResult result, Instant checkedInAt) {}
