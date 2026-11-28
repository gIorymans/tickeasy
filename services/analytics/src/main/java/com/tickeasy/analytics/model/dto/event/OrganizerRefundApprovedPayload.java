package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrganizerRefundApprovedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundRequestId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId,
    @NotEmpty(message = "VALIDATION_ERROR")
        List<@Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String> sessionIds,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(
            regexp =
                "^(SESSION_CANCELLED|EVENT_CANCELLED|EVENT_INTERRUPTED|ORGANIZER_COMPENSATION)$",
            message = "VALIDATION_ERROR")
        String reasonType,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
        String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String approvedBy,
    @NotNull(message = "VALIDATION_ERROR") Instant approvedAt) {}
