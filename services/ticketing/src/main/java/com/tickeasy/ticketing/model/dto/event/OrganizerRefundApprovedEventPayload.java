package com.tickeasy.ticketing.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrganizerRefundApprovedEventPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundRequestId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotEmpty(message = "VALIDATION_ERROR")
        List<@Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String> sessionIds,
    @NotBlank(message = "VALIDATION_ERROR") String reasonType) {}
