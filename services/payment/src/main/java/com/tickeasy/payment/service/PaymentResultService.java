package com.tickeasy.payment.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.payment.model.dto.session.PaymentCallbackResult;
import com.tickeasy.payment.model.entity.PaymentMethod;
import java.util.UUID;

/**
 * Applies provider results to payment transactions. Shared by every provider callback (the fake
 * provider now, the MoMo webhook later), so status changes and events follow one path.
 */
public interface PaymentResultService {

  /**
   * Logs the raw callback in payment_webhooks and, when the signature is valid and the transaction
   * is still PENDING, moves it to SUCCESS, FAILED or CANCELLED and writes PAYMENT_SUCCEEDED or
   * PAYMENT_FAILED to the outbox in the same transaction. Repeated callbacks change nothing.
   */
  PaymentCallbackResult handleCallback(PaymentMethod.Provider provider, JsonNode payload);

  /**
   * For PENDING transactions of the order whose expires_at plus the configured grace period has
   * passed, asks the provider for a final result; applies it if there is one, otherwise marks the
   * transaction EXPIRED and writes PAYMENT_FAILED. Transactions whose provider cannot be queried
   * stay PENDING.
   */
  void expireOverdue(UUID orderId);

  /**
   * Asks the provider for the result of one PENDING transaction and applies it when final, under
   * the row lock so a callback arriving at the same time cannot emit a second event. Covers
   * gateways that do not call back on failure and setups without a public callback URL.
   *
   * @return true when the transaction left PENDING
   */
  boolean reconcile(UUID paymentTransactionId);
}
