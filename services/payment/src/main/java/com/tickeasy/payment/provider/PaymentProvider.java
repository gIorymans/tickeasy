package com.tickeasy.payment.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.Refund;
import java.util.Optional;

/**
 * Boundary to one payment gateway. Payment flows only talk to this interface, so a new gateway
 * (MoMo, VNPAY) plugs in as one more Spring bean without changing session or result handling.
 */
public interface PaymentProvider {

  /** Provider handled by this implementation; at most one bean per provider. */
  PaymentMethod.Provider provider();

  /**
   * Creates the payment link at the gateway. The payment transaction id is sent as the gateway
   * order reference, so callbacks can be matched back to the transaction.
   *
   * @throws com.tickeasy.payment.exception.PaymentException with {@code
   *     PAYMENT_PROVIDER_UNAVAILABLE} when the gateway cannot be reached or rejects the request
   */
  ProviderSession createSession(ProviderSessionRequest request);

  /**
   * Parses a callback/IPN body and verifies its signature. Never throws for a forged or malformed
   * body: it answers {@code signatureValid = false} so the raw payload can still be audited.
   */
  ProviderCallback verifyCallback(JsonNode payload);

  /**
   * Asks the gateway for the final result of a transaction still PENDING locally, used before a
   * session is expired. Empty when the gateway has no final result.
   */
  Optional<ProviderPaymentResult> queryResult(PaymentTransaction transaction);

  default ProviderRefundResult refund(ProviderRefundRequest request) {
    return ProviderRefundResult.permanentFailure(
        "REFUND_NOT_SUPPORTED",
        "Provider " + provider() + " does not support refunds",
        "UNSUPPORTED");
  }

  default ProviderRefundResult queryRefund(Refund refund) {
    return ProviderRefundResult.permanentFailure(
        "REFUND_QUERY_NOT_SUPPORTED",
        "Provider " + provider() + " does not support refund status query",
        "UNSUPPORTED");
  }
}
