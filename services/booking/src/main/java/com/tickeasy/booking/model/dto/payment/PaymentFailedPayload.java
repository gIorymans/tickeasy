package com.tickeasy.booking.model.dto.payment;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

/**
 * Fields of {@code PAYMENT_FAILED} v1 that Booking needs to cancel the order, see
 * libs/tickeasy-contracts/event-contracts/schemas/payment/payment-failed.v1.schema.json.
 *
 * @param status {@code FAILED}, {@code CANCELLED} or {@code EXPIRED}
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PaymentFailedPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = "^(FAILED|CANCELLED|EXPIRED)$", message = "VALIDATION_ERROR")
        String status,
    @NotNull(message = "VALIDATION_ERROR") Instant failedAt) {}
