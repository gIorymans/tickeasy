package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrganizerOrderRefundCompletedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^(PAID|CANCELLED)$", message = "VALIDATION_ERROR")
        String orderStatus,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^FULLY_REFUNDED$", message = "VALIDATION_ERROR")
        String refundStatus,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orderCancellationId,
    @NotNull(message = "VALIDATION_ERROR")
        List<@Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String> refundIds,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundRequestId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String refundBatchId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(
            regexp =
                "^(SESSION_CANCELLED|EVENT_CANCELLED|EVENT_INTERRUPTED|ORGANIZER_COMPENSATION)$",
            message = "VALIDATION_ERROR")
        String reasonType,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^ORGANIZER_REFUND$", message = "VALIDATION_ERROR")
        String sourceType,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long targetRefundAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long previousRefundedAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long additionalRefundedAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long totalRefundedAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayPaymentFeeAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayRefundFeeTotalAmount,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
        String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant completedAt) {}
