package com.tickeasy.booking.model.dto.payment;

import java.time.Instant;

/**
 * Payment state of an order aggregated by Payment GetOrderPaymentStatus.
 *
 * @param payUrl link of the pending transaction, null unless {@code PENDING}
 * @param expiresAt expiry of the pending transaction, null unless {@code PENDING}
 * @param methodCode payment method of the deciding transaction, null for {@code NONE}
 * @param methodName display name of the payment method, null when unknown
 * @param providerTransId provider transaction id, null until the provider reports one
 * @param status {@code SUCCESS}, {@code PENDING}, {@code FAILED}, {@code CANCELLED}, {@code
 *     EXPIRED} or {@code NONE}
 */
public record OrderPaymentStatus(
    String status,
    String payUrl,
    Instant expiresAt,
    String methodCode,
    String methodName,
    String providerTransId) {

  public static final String SUCCESS = "SUCCESS";
  public static final String PENDING = "PENDING";
  public static final String EXPIRED = "EXPIRED";
  public static final String NONE = "NONE";

  /** Whether Payment may still report or has reported a success, so the order must stay. */
  public boolean mayStillSucceed() {
    return SUCCESS.equals(status) || PENDING.equals(status);
  }
}
