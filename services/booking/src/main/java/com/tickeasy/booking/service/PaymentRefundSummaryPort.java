package com.tickeasy.booking.service;

import java.util.List;
import java.util.UUID;

public interface PaymentRefundSummaryPort {

  record OrderRefundSummary(
      long successfulRefundedAmount,
      long pendingRefundAmount,
      List<UUID> successfulRefundIds,
      long totalRefundGatewayFeeAmount) {}

  OrderRefundSummary getOrderRefundSummary(
      UUID orderId, UUID excludeBatchItemId, UUID excludeCancellationId);

  default OrderRefundSummary getOrderRefundSummary(UUID orderId, UUID excludeBatchItemId) {
    return getOrderRefundSummary(orderId, excludeBatchItemId, null);
  }

  default OrderRefundSummary getOrderRefundSummary(UUID orderId) {
    return getOrderRefundSummary(orderId, null, null);
  }
}
