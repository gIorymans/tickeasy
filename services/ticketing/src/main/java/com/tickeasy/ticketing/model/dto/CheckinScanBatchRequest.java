package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/** Request body of {@code POST /api/v1/checkin-scan-batches} (1 to 200 offline scans). */
public record CheckinScanBatchRequest(
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 100, message = "VALIDATION_ERROR")
        String syncBatchId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String eventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    List<CheckinScanBatchItemRequest> scans) {}
