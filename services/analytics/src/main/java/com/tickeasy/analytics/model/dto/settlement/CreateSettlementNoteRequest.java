package com.tickeasy.analytics.model.dto.settlement;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateSettlementNoteRequest(
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 2000, message = "VALIDATION_ERROR")
        String content) {}
