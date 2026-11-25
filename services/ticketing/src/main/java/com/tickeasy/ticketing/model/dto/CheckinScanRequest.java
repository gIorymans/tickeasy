package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

/**
 * Request body of {@code POST /api/v1/checkin-scans}. {@code toString} redacts {@code qrPayload}.
 */
public record CheckinScanRequest(
    @NotBlank(message = "CHECKIN_SCAN_ID_INVALID")
        @Pattern(regexp = Patterns.UUID, message = "CHECKIN_SCAN_ID_INVALID")
        String scanId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String eventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    CheckinScan.Method method,
    String qrPayload,
    String ticketId,
    @NotNull(message = "VALIDATION_ERROR") Instant scannedAt) {

  @Override
  public String toString() {
    return "CheckinScanRequest[scanId="
        + scanId
        + ", eventId="
        + eventId
        + ", sessionId="
        + sessionId
        + ", method="
        + method
        + ", ticketId="
        + ticketId
        + ", scannedAt="
        + scannedAt
        + ", qrPayload=redacted]";
  }
}
