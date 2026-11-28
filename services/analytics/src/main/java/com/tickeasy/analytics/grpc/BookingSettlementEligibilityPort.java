package com.tickeasy.analytics.grpc;

import java.util.UUID;

public interface BookingSettlementEligibilityPort {

  EligibilityResult checkEventSettlementEligibility(UUID eventId);

  record EligibilityResult(
      boolean eligible,
      boolean hasPendingCancellations,
      boolean hasPendingRefundBatches,
      int pendingCancellationCount,
      int pendingRefundBatchCount) {}
}
