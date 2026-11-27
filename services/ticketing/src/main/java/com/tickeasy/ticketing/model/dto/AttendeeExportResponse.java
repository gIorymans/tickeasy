package com.tickeasy.ticketing.model.dto;

import com.tickeasy.ticketing.model.entity.AttendeeExport;
import java.time.Instant;

public record AttendeeExportResponse(
    String exportId,
    String eventId,
    AttendeeExport.Status status,
    String fileName,
    Integer rowCount,
    String downloadUrl,
    String errorMessage,
    Instant createdAt,
    Instant completedAt,
    Instant expiresAt) {}
