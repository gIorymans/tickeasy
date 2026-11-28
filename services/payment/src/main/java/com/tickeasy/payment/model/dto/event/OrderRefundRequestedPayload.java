package com.tickeasy.payment.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderRefundRequestedPayload(
    @NotBlank @Pattern(regexp = Patterns.UUID) String orderId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String catalogEventId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String orgId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String sessionId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String buyerAccountId,
    @Pattern(regexp = Patterns.UUID) String paymentTransactionId,
    @Pattern(regexp = Patterns.UUID) String orderCancellationId,
    @Pattern(regexp = Patterns.UUID) String refundRequestId,
    @Pattern(regexp = Patterns.UUID) String refundBatchId,
    @NotBlank @Pattern(regexp = "^(BUYER_CANCELLATION|ORGANIZER_REFUND)$") String sourceType,
    @NotBlank
        @Pattern(
            regexp =
                "^(BUYER_CANCELLED|SESSION_CANCELLED|EVENT_CANCELLED"
                    + "|EVENT_INTERRUPTED|ORGANIZER_COMPENSATION)$")
        String reasonType,
    @NotNull @Min(1) Long refundAmount,
    @NotBlank @Pattern(regexp = "^VND$") String currency,
    @NotBlank @Size(max = 255) String idempotencyKey,
    @NotBlank @Size(max = 50) String feeConfigVersion,
    @NotNull Instant requestedAt) {}
