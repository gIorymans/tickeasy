package com.tickeasy.payment.model.dto.session;

import java.time.Instant;
import java.util.UUID;

/**
 * Aggregated payment status of an order.
 *
 * @param status SUCCESS, PENDING, FAILED, CANCELLED, EXPIRED or NONE
 * @param paymentTransactionId transaction that decided the status, null for NONE
 * @param paidAt set only for SUCCESS
 * @param payUrl link of the pending transaction, null unless PENDING
 * @param expiresAt expiry of the pending transaction, null unless PENDING
 * @param methodCode payment method of the deciding transaction, null for NONE
 * @param methodName display name of the payment method, null when unknown
 */
public record OrderPaymentStatusResult(
    String status,
    UUID paymentTransactionId,
    String providerTransId,
    long amount,
    Instant paidAt,
    String payUrl,
    Instant expiresAt,
    String methodCode,
    String methodName) {

  public static final String STATUS_NONE = "NONE";

  public static OrderPaymentStatusResult none() {
    return new OrderPaymentStatusResult(STATUS_NONE, null, null, 0, null, null, null, null, null);
  }
}
