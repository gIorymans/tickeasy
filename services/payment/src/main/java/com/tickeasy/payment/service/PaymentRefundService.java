package com.tickeasy.payment.service;

import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.payment.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import java.util.UUID;

public interface PaymentRefundService {

  UUID prepareRefundRequest(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  /**
   * Creates the full refund of a payment that arrived after its order was cancelled and its seats
   * were gone. The platform bears the gateway fees.
   *
   * @return the refund to execute, or null when it already exists or cannot be made
   */
  UUID prepareLatePaymentRefund(OrderAutoRefundRequestedPayload payload);

  void executeRefundAttempt(UUID refundId, String correlationId, String causationId);

  void handleRefundRequested(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  void reconcileUnknownRefund(UUID refundId);

  void retryPendingRefund(UUID refundId);
}
