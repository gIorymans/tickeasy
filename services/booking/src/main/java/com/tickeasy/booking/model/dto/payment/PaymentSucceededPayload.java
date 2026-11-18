package com.tickeasy.booking.model.dto.payment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

/**
 * Fields of {@code PAYMENT_SUCCEEDED} v1 that Booking needs to settle the order, see
 * libs/tickeasy-contracts/event-contracts/schemas/payment/payment-succeeded.v1.schema.json.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PaymentSucceededPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    String providerTransId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
        Long amount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayFeeAmount,
    @NotBlank(message = "VALIDATION_ERROR") String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant paidAt) {}
