package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.order.CreateOrderRequest;
import com.tickeasy.booking.model.dto.order.CreatePaymentSessionRequest;
import com.tickeasy.booking.model.dto.order.ListOrdersRequest;
import com.tickeasy.booking.model.dto.order.OrderResponse;
import com.tickeasy.booking.model.dto.order.OrderSummaryResponse;
import com.tickeasy.booking.model.dto.order.PaymentSessionResponse;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

/** Orders of the signed-in buyer (booking step 3) and their payment sessions. */
public interface OrderService {

  /**
   * Creates a {@code PENDING_PAYMENT} order from a held reservation of the account, at the prices
   * of its checkout summary, and keeps its seats until the payment time and grace have ended.
   */
  OrderResponse create(UUID accountId, CreateOrderRequest request);

  /** Orders of the account, newest first. */
  PageResponse<OrderSummaryResponse> list(UUID accountId, ListOrdersRequest request);

  /** One order of the account with its tickets. */
  OrderResponse get(UUID accountId, UUID orderId);

  /**
   * Creates the payment session of a {@code PENDING_PAYMENT} order, or returns the one already
   * created with the same idempotency key.
   */
  PaymentSessionResponse createPaymentSession(
      UUID accountId, UUID orderId, String idempotencyKey, CreatePaymentSessionRequest request);
}
