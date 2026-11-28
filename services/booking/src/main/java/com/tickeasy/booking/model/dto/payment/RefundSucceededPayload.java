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
public record RefundSucceededPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orderCancellationId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String refundRequestId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String refundBatchId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^(BUYER_CANCELLATION|ORGANIZER_REFUND)$", message = "VALIDATION_ERROR")
        String sourceType,
    @NotBlank(message = "VALIDATION_ERROR") String reasonType,
    @NotBlank(message = "VALIDATION_ERROR") String provider,
    String providerRefundId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
        Long refundAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayFeeAmount,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
        String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant completedAt) {}
