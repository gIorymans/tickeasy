package com.tickeasy.ticketing.model.dto;

import java.time.Instant;

/** Response payload of {@code POST /api/v1/checkin-scans}. */
public record CheckinScanResponse(
    String scanId,
    CheckinResult result,
    String ticketId,
    String ticketClassName,
    String seatLabel,
    String customerNameMasked,
    Instant firstCheckedInAt) {}
