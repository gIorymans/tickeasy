package com.tickeasy.booking.model.dto.reservation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/**
 * Voucher code typed by the buyer; compared upper case. A reservation has at most one voucher, so
 * applying another code replaces the current one.
 */
public record ApplyVoucherRequest(
    @NotBlank(message = "BOOKING_VOUCHER_CODE_INVALID")
        @Pattern(regexp = "^[A-Za-z0-9_-]{3,50}$", message = "BOOKING_VOUCHER_CODE_INVALID")
        String code) {}
