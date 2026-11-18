package com.tickeasy.payment.model.dto.session;

import com.tickeasy.payment.model.entity.PaymentTransaction;
import java.util.UUID;

/**
 * Outcome of handling one provider callback.
 *
 * @param webhookId payment_webhooks row that logged the callback
 * @param paymentTransactionId matched transaction, null when none matched
 * @param transactionStatus status after handling, null when no transaction matched
 * @param eventType PAYMENT_SUCCEEDED or PAYMENT_FAILED when an event was written, otherwise null
 * @param eventId outbox event id, null when no event was written
 */
public record PaymentCallbackResult(
    UUID webhookId,
    Outcome outcome,
    UUID paymentTransactionId,
    PaymentTransaction.Status transactionStatus,
    String eventType,
    UUID eventId) {

  public enum Outcome {
    /** The transaction left PENDING and an event was written to the outbox. */
    APPLIED,
    /** The transaction was already final; nothing changed (duplicate or late callback). */
    ALREADY_FINAL,
    /** Signature check failed; only the raw payload was logged. */
    SIGNATURE_INVALID,
    /** No transaction matches the callback. */
    TRANSACTION_NOT_FOUND,
    /** The reported amount differs from the transaction amount; nothing changed. */
    AMOUNT_MISMATCH
  }
}
