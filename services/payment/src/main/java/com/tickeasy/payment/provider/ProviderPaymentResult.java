package com.tickeasy.payment.provider;

import java.util.UUID;

/**
 * Final result reported by a gateway for one payment transaction.
 *
 * @param paymentTransactionId transaction the gateway reports on
 * @param providerEventId id of the callback/IPN itself, null if the gateway has none
 * @param providerTransId gateway transaction id, null when the gateway did not create one
 * @param amount amount reported by the gateway, null if not reported
 * @param outcome final outcome
 * @param resultCode raw gateway result code
 * @param message gateway message, may contain no PII
 */
public record ProviderPaymentResult(
    UUID paymentTransactionId,
    String providerEventId,
    String providerTransId,
    Long amount,
    Outcome outcome,
    String resultCode,
    String message) {

  /** Final outcomes a gateway can report; each maps to one terminal transaction status. */
  public enum Outcome {
    SUCCESS,
    FAILED,
    CANCELLED
  }
}
