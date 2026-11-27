package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import com.tickeasy.analytics.model.dto.event.OrganizerOrderRefundCompletedPayload;
import java.util.UUID;

public interface FinancialFactService {

  boolean recordOrderPaid(OrderPaidPayload orderPaid, UUID sourceEventId);

  boolean recordOrderCancelled(OrderCancelledPayload orderCancelled, UUID sourceEventId);

  boolean recordOrganizerOrderRefundCompleted(
      OrganizerOrderRefundCompletedPayload refundCompleted, UUID sourceEventId);
}
