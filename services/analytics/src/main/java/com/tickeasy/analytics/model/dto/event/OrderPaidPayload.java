package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

/**
 * Fields of {@code ORDER_PAID} v1 that Analytics records as the {@code ORDER_PAID} financial fact,
 * see libs/tickeasy-contracts/event-contracts/schemas/order/order-paid.v1.schema.json. Every amount
 * is a Booking snapshot and is stored as is. Buyer contact and items are not needed by the fact and
 * are ignored, so no PII reaches Analytics.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderPaidPayload(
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
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
        Integer sessionNo,
    @NotNull(message = "VALIDATION_ERROR") Instant sessionStartAt,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String voucherId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long subtotalAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long organizerDiscountAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long platformDiscountAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long payableAmount,
    @NotNull(message = "VALIDATION_ERROR")
        @Min(value = 0, message = "VALIDATION_ERROR")
        @Max(value = 10000, message = "VALIDATION_ERROR")
        Integer platformFeeRateBp,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long platformFeeAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayPaymentFeeAmount,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
        String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant paidAt) {}
