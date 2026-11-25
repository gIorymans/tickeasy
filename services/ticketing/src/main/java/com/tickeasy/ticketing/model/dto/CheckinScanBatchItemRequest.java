package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.CheckinScan;
import java.time.Instant;

/** One offline scan entry inside {@link CheckinScanBatchRequest}. */
public record CheckinScanBatchItemRequest(
    String scanId,
    CheckinScan.Method method,
    String qrPayload,
    String ticketId,
    Instant scannedAt) {

  @Override
  public String toString() {
    return "CheckinScanBatchItemRequest[scanId="
        + scanId
        + ", method="
        + method
        + ", ticketId="
        + ticketId
        + ", scannedAt="
        + scannedAt
        + ", qrPayload=redacted]";
  }
}
