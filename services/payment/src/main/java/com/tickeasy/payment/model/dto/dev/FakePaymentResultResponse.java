package com.tickeasy.payment.model.dto.dev;

import java.util.UUID;

/**
 * What happened to a simulated callback.
 *
 * @param outcome APPLIED, ALREADY_FINAL, TRANSACTION_NOT_FOUND or AMOUNT_MISMATCH
 * @param transactionStatus status of the transaction after handling
 * @param eventType PAYMENT_SUCCEEDED or PAYMENT_FAILED, null when no event was written
 * @param eventId outbox event id, null when no event was written
 */
public record FakePaymentResultResponse(
    UUID webhookId,
    UUID paymentTransactionId,
    String outcome,
    String transactionStatus,
    String eventType,
    UUID eventId) {}
