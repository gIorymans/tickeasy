package com.tickeasy.payment.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/**
 * Payload of {@code ORDER_AUTO_REFUND_REQUESTED} v1
 * (event-contracts/schemas/order/order-auto-refund-requested.v1): a late payment whose tickets are
 * gone, returned in full.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderAutoRefundRequestedPayload(
    @NotBlank @Pattern(regexp = Patterns.UUID) String orderId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String catalogEventId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String orgId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String sessionId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String buyerAccountId,
    @NotBlank @Pattern(regexp = Patterns.UUID) String paymentTransactionId,
    String providerTransId,
    @NotNull @Min(1) Long refundAmount,
    @NotBlank @Pattern(regexp = "^VND$") String currency,
    @NotBlank @Pattern(regexp = "^LATE_PAYMENT_SEAT_UNAVAILABLE$") String reasonType,
    @NotBlank @Size(max = 255) String idempotencyKey,
    @NotNull Instant requestedAt) {}
