package com.tickeasy.analytics.grpc;

import java.util.UUID;

public interface CatalogRefundCheckPort {

  PendingRefundStatus checkPendingRefundRequests(UUID eventId);

  record PendingRefundStatus(boolean hasPendingRefundRequests, int pendingCount) {}
}
