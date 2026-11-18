package com.tickeasy.booking.model.dto.order;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Payment method chosen by the buyer for an order.
 *
 * @param methodCode code of an active payment method of Payment, e.g. {@code MOMO_WALLET}
 */
public record CreatePaymentSessionRequest(
    @NotBlank(message = "BOOKING_PAYMENT_METHOD_CODE_INVALID")
        @Pattern(regexp = "^[A-Z0-9_]{1,50}$", message = "BOOKING_PAYMENT_METHOD_CODE_INVALID")
        String methodCode) {}
