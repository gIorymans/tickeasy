package com.tickeasy.analytics.model.dto.settlement;

import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record CreateSettlementHoldRequest(
    @NotNull(message = "VALIDATION_ERROR") SettlementHold.ReasonType reasonType,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String referenceId,
    @Size(max = 500, message = "VALIDATION_ERROR") String note) {}
