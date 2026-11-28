package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.cancellation.CancellationQuoteResponse;
import com.tickeasy.booking.model.dto.cancellation.CreateCancellationResult;
import com.tickeasy.booking.model.dto.cancellation.CreateOrderCancellationRequest;
import com.tickeasy.booking.model.dto.cancellation.OrderCancellationResponse;
import java.util.UUID;

public interface OrderCancellationService {

  CancellationQuoteResponse getQuote(UUID buyerAccountId, UUID orderId);

  CreateCancellationResult createCancellation(
      UUID buyerAccountId,
      UUID orderId,
      String idempotencyKey,
      CreateOrderCancellationRequest request);

  OrderCancellationResponse getCancellation(UUID buyerAccountId, UUID orderId);
}
