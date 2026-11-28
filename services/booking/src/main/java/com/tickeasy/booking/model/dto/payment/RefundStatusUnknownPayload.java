package com.tickeasy.booking.model.dto.payment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

@JsonIgnoreProperties(ignoreUnknown = true)
public record RefundStatusUnknownPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orderCancellationId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String refundRequestId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String refundBatchId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^(BUYER_CANCELLATION|ORGANIZER_REFUND)$", message = "VALIDATION_ERROR")
        String sourceType,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
        Integer attemptCount,
    Instant nextQueryAt,
    @Size(max = 100, message = "VALIDATION_ERROR") String providerStatus,
    @Size(max = 500, message = "VALIDATION_ERROR") String errorMessage) {}
