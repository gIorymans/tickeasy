package com.tickeasy.payment.service;

import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.payment.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import java.util.UUID;

public interface PaymentRefundService {

  UUID prepareRefundRequest(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  /**
   * Records the full refund of a payment that arrived after its tickets were gone. It retries like
   * any other refund but publishes only {@code PAYMENT_REFUNDED}, once the money is returned.
   *
   * @return the refund to execute, or null when there is nothing to execute
   */
  UUID prepareLatePaymentRefund(OrderAutoRefundRequestedPayload payload, EventEnvelope envelope);

  void executeRefundAttempt(UUID refundId, String correlationId, String causationId);

  void handleRefundRequested(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  void reconcileUnknownRefund(UUID refundId);

  void retryPendingRefund(UUID refundId);
}
