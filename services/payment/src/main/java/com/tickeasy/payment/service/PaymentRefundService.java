package com.tickeasy.payment.service;

import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import java.util.UUID;

public interface PaymentRefundService {

  UUID prepareRefundRequest(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  void executeRefundAttempt(UUID refundId, String correlationId, String causationId);

  void handleRefundRequested(OrderRefundRequestedPayload payload, EventEnvelope envelope);

  void reconcileUnknownRefund(UUID refundId);

  void retryPendingRefund(UUID refundId);
}
