package com.tickeasy.booking.model.dto.reservation;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Who receives the tickets of a reservation (booking-reservation-business 2.3): the email gets the
 * tickets and the order confirmation, the phone finds the tickets at the gate.
 *
 * @param fullName optional: blank or missing is kept as null; the name is not required to order
 * @param identityNumber 12-digit citizen ID; required only when the event checks the identity of
 *     ticket holders, ignored otherwise
 */
public record UpdateRecipientRequest(
    @Size(max = 255, message = "BOOKING_RECIPIENT_NAME_INVALID") String fullName,
    @NotBlank(message = "BOOKING_RECIPIENT_EMAIL_INVALID")
        @Email(message = "BOOKING_RECIPIENT_EMAIL_INVALID")
        @Size(max = 255, message = "BOOKING_RECIPIENT_EMAIL_INVALID")
        String email,
    @NotBlank(message = "BOOKING_RECIPIENT_PHONE_INVALID")
        @Pattern(regexp = "^(0|\\+84)[35789][0-9]{8}$", message = "BOOKING_RECIPIENT_PHONE_INVALID")
        String phone,
    @Pattern(regexp = "^\\d{12}$", message = "BOOKING_RECIPIENT_IDENTITY_INVALID")
        String identityNumber) {}
