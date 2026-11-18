package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.order.CreateOrderRequest;
import com.tickeasy.booking.model.dto.order.CreatePaymentSessionRequest;
import com.tickeasy.booking.model.dto.order.ListOrdersRequest;
import com.tickeasy.booking.model.dto.order.OrderResponse;
import com.tickeasy.booking.model.dto.order.OrderSummaryResponse;
import com.tickeasy.booking.model.dto.order.PaymentSessionResponse;
import com.tickeasy.booking.service.OrderService;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.idempotency.Idempotent;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Orders of the signed-in buyer (booking step 3, ticket-reservation-flow.md 1.3 and 1.4). Both POST
 * endpoints require an {@code Idempotency-Key} header: a retry with the same key and body replays
 * the first response (header {@code Idempotent-Replayed: true}) instead of creating a second order
 * or payment session.
 */
@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderController {

  private static final String IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

  private final OrderService orderService;

  /**
   * Creates a {@code PENDING_PAYMENT} order from a held reservation, with the recipient, voucher
   * and prices of its checkout summary. The seats stay held until {@code expiresAt} (the hold
   * expiry) plus a payment grace.
   *
   * @return HTTP 201 with the order; 400 {@code BOOKING_RESERVATION_ID_INVALID}, {@code
   *     ERR_IDEMPOTENCY_KEY_REQUIRED} or {@code ERR_IDEMPOTENCY_KEY_INVALID}; 404 {@code
   *     BOOKING_RESERVATION_NOT_FOUND}; 409 when the hold has ended or was already ordered, the
   *     recipient is missing, the voucher no longer applies, the sale closed, the order would be
   *     free, or the same key is still running; 422 {@code ERR_IDEMPOTENCY_KEY_REUSED}
   */
  @PostMapping
  @Idempotent(scope = "orders.create")
  public ResponseEntity<ApiResponse<OrderResponse>> create(
      @Valid @RequestBody CreateOrderRequest request) {
    UserContext actor = UserContextHolder.require();
    OrderResponse order = orderService.create(actor.getUserId(), request);
    URI location = URI.create("/api/v1/orders/" + order.orderId());
    return ResponseEntity.created(location).body(ApiResponse.created(order));
  }

  /**
   * Orders of the caller, newest first, optionally of one status.
   *
   * @return HTTP 200 with a page; 400 {@code ERR_PAGE_INDEX}, {@code ERR_PAGE_SIZE} or {@code
   *     BOOKING_ORDER_STATUS_INVALID}
   */
  @GetMapping
  public ResponseEntity<ApiResponse<PageResponse<OrderSummaryResponse>>> list(
      @Valid ListOrdersRequest request) {
    UserContext actor = UserContextHolder.require();
    PageResponse<OrderSummaryResponse> page = orderService.list(actor.getUserId(), request);
    return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(page));
  }

  /**
   * One order of the caller with its tickets; the payment result page polls it until the order is
   * {@code PAID} or {@code CANCELLED}.
   *
   * @return HTTP 200 with the order, 400 {@code BOOKING_ORDER_ID_INVALID} or 404 {@code
   *     BOOKING_ORDER_NOT_FOUND}
   */
  @GetMapping("/{orderId}")
  public ResponseEntity<ApiResponse<OrderResponse>> get(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_ORDER_ID_INVALID")
          String orderId) {
    UserContext actor = UserContextHolder.require();
    OrderResponse order = orderService.get(actor.getUserId(), UUID.fromString(orderId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(order));
  }

  /**
   * Opens the payment session of a {@code PENDING_PAYMENT} order with the chosen method through
   * Payment; the buyer is sent to {@code payUrl}. Payment returns the same session for the same
   * key.
   *
   * @return HTTP 201 with the session; 400 {@code BOOKING_ORDER_ID_INVALID}, {@code
   *     BOOKING_PAYMENT_METHOD_CODE_INVALID} or an idempotency key error; 404 {@code
   *     BOOKING_ORDER_NOT_FOUND} or {@code PAYMENT_METHOD_NOT_FOUND}; 409 {@code
   *     BOOKING_ORDER_ALREADY_PAID}, {@code BOOKING_ORDER_CANCELLED}, {@code
   *     BOOKING_ORDER_PAYMENT_EXPIRED}, {@code PAYMENT_METHOD_INACTIVE}, {@code
   *     PAYMENT_PROVIDER_UNSUPPORTED}, {@code PAYMENT_ORDER_ALREADY_PAID}; 503 {@code
   *     BOOKING_PAYMENT_UNAVAILABLE} or {@code PAYMENT_PROVIDER_UNAVAILABLE}
   */
  @PostMapping("/{orderId}/payment-sessions")
  @Idempotent(scope = "orders.payment-sessions.create")
  public ResponseEntity<ApiResponse<PaymentSessionResponse>> createPaymentSession(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_ORDER_ID_INVALID")
          String orderId,
      @RequestHeader(value = IDEMPOTENCY_KEY_HEADER, required = false) String idempotencyKey,
      @Valid @RequestBody CreatePaymentSessionRequest request) {
    UserContext actor = UserContextHolder.require();
    PaymentSessionResponse session =
        orderService.createPaymentSession(
            actor.getUserId(), UUID.fromString(orderId), idempotencyKey, request);
    return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.created(session));
  }
}
