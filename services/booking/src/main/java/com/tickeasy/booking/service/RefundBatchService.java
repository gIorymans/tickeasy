package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.catalog.OrganizerRefundApprovedPayload;
import com.tickeasy.booking.model.dto.payment.RefundFailedPayload;
import com.tickeasy.booking.model.dto.payment.RefundRetryScheduledPayload;
import com.tickeasy.booking.model.dto.payment.RefundStatusUnknownPayload;
import com.tickeasy.booking.model.dto.payment.RefundSucceededPayload;
import com.tickeasy.booking.model.dto.payment.RefundSupersededPayload;
import com.tickeasy.booking.model.dto.refund.RefundBatchItemResponse;
import com.tickeasy.booking.model.dto.refund.RefundBatchProgressResponse;
import com.tickeasy.booking.model.dto.settlement.RefundFundingAvailablePayload;
import com.tickeasy.common.event.EventEnvelope;
import java.util.UUID;

public interface RefundBatchService {

  void prepareBatch(
      OrganizerRefundApprovedPayload payload, String correlationId, String causationId);

  void handleFundingAvailable(
      RefundFundingAvailablePayload payload, String correlationId, String causationId);

  void processPendingItem(UUID itemId);

  void handleRefundSucceeded(RefundSucceededPayload payload, EventEnvelope envelope);

  void handleRefundFailed(RefundFailedPayload payload, EventEnvelope envelope);

  void handleRefundRetryScheduled(RefundRetryScheduledPayload payload, EventEnvelope envelope);

  void handleRefundStatusUnknown(RefundStatusUnknownPayload payload, EventEnvelope envelope);

  void handleRefundSuperseded(RefundSupersededPayload payload, EventEnvelope envelope);

  RefundBatchProgressResponse getRefundBatch(UUID refundBatchId);

  RefundBatchProgressResponse getRefundBatchByRefundRequestId(UUID refundRequestId);

  RefundBatchItemResponse retryActionRequiredItem(
      UUID refundBatchId, UUID itemId, UUID adminAccountId);
}
