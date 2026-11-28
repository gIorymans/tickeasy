package com.tickeasy.analytics.model.dto.settlement;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateSettlementExportRequest(
    String status,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orgId,
    @Pattern(regexp = Patterns.UUID, message = "ANALYTICS_EVENT_ID_INVALID") String eventId,
    @Size(max = 100, message = "VALIDATION_ERROR") String keyword) {}
