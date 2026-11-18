package com.tickeasy.payment.service;

import com.tickeasy.payment.model.dto.session.CreatePaymentSessionCommand;
import com.tickeasy.payment.model.dto.session.OrderPaymentStatusResult;
import com.tickeasy.payment.model.dto.session.PaymentSessionResult;
import java.util.UUID;

/** Payment sessions requested by Booking over gRPC. */
public interface PaymentSessionService {

  /**
   * Creates a PENDING transaction and its provider payment link, or returns the transaction already
   * created with the same idempotency key.
   */
  PaymentSessionResult createSession(CreatePaymentSessionCommand command);

  /** Aggregates every transaction of the order after expiring sessions past expires_at + grace. */
  OrderPaymentStatusResult getOrderPaymentStatus(UUID orderId);
}
