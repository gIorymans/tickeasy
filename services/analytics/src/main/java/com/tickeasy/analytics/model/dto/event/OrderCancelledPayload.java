package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;

/**
 * Fields of {@code ORDER_CANCELLED} v1 that Analytics needs to decide whether the cancellation is a
 * financial fact, see
 * libs/tickeasy-contracts/event-contracts/schemas/order/order-cancelled.v1.schema.json. Released
 * items are ignored.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderCancelledPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(
            regexp = "^(PAYMENT_FAILED|PAYMENT_EXPIRED|BUYER_CANCELLED)$",
            message = "VALIDATION_ERROR")
        String cancellationReasonType,
    @NotNull(message = "VALIDATION_ERROR") Boolean wasPaid,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long payableAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long refundedAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long retainedAmount,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant cancelledAt) {

  public static final String REASON_PAYMENT_FAILED = "PAYMENT_FAILED";
  public static final String REASON_PAYMENT_EXPIRED = "PAYMENT_EXPIRED";
  public static final String REASON_BUYER_CANCELLED = "BUYER_CANCELLED";
}
