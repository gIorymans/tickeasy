package com.tickeasy.booking.model.dto.payment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

@JsonIgnoreProperties(ignoreUnknown = true)
public record RefundSupersededPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orderCancellationId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String supersededByRefundId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundRequestId,
    Instant supersededAt) {}
