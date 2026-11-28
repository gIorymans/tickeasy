package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.booking.service.PaymentRefundPort;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class OutboxPaymentRefundAdapter implements PaymentRefundPort {

  private final OrderEventProducer orderEventProducer;

  @Override
  public UUID requestRefund(
      OrderRefundRequestedPayload payload, String correlationId, String causationId) {
    return orderEventProducer.publishOrderRefundRequested(payload, correlationId, causationId);
  }
}
