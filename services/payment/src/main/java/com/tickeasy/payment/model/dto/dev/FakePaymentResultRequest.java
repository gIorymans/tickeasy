package com.tickeasy.payment.model.dto.dev;

import com.tickeasy.payment.provider.ProviderPaymentResult;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Result the fake gateway should report for one transaction.
 *
 * @param paymentTransactionId canonical UUID of a FAKE_PROVIDER transaction
 * @param result SUCCESS, FAILED or CANCELLED
 * @param failureReason optional reason for FAILED or CANCELLED, ignored for SUCCESS
 * @param invalidSignature true to send a forged signature; defaults to false
 */
public record FakePaymentResultRequest(
    @NotBlank(message = "PAYMENT_TRANSACTION_ID_INVALID")
        @Pattern(regexp = UUID_PATTERN, message = "PAYMENT_TRANSACTION_ID_INVALID")
        String paymentTransactionId,
    @NotNull(message = "PAYMENT_RESULT_REQUIRED") ProviderPaymentResult.Outcome result,
    @Size(max = 255, message = "PAYMENT_FAILURE_REASON_TOO_LONG") String failureReason,
    Boolean invalidSignature) {

  public static final String UUID_PATTERN =
      "^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$";
}
