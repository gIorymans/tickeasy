package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import java.util.UUID;

public interface PaymentRefundPort {

  UUID requestRefund(OrderRefundRequestedPayload payload, String correlationId, String causationId);
}
