package com.tickeasy.booking.model.dto.order;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

/**
 * Confirms a held reservation as an order waiting for payment (booking step 3). Recipient and
 * voucher were set on the reservation at checkout, so the order takes them from there.
 *
 * @param reservationId held reservation of the caller
 * @param expectedPayableAmount optional amount in VND the buyer saw at checkout; when it differs
 *     from the current total the order is not created and {@code BOOKING_PRICE_CHANGED} is answered
 */
public record CreateOrderRequest(
    @NotBlank(message = "BOOKING_RESERVATION_ID_INVALID")
        @Pattern(regexp = Patterns.UUID, message = "BOOKING_RESERVATION_ID_INVALID")
        String reservationId,
    @Positive(message = "BOOKING_EXPECTED_PAYABLE_AMOUNT_INVALID") Long expectedPayableAmount) {}
