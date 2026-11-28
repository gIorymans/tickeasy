package com.tickeasy.booking.controller;

import com.tickeasy.booking.model.dto.cancellation.CancellationQuoteResponse;
import com.tickeasy.booking.model.dto.cancellation.CreateCancellationResult;
import com.tickeasy.booking.model.dto.cancellation.CreateOrderCancellationRequest;
import com.tickeasy.booking.model.dto.cancellation.OrderCancellationResponse;
import com.tickeasy.booking.service.OrderCancellationService;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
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

@RestController
@RequestMapping("/api/v1/orders")
@RequiredArgsConstructor
public class OrderCancellationController {

  private static final String IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

  private final OrderCancellationService orderCancellationService;

  @GetMapping("/{orderId}/cancellation-quote")
  public ResponseEntity<ApiResponse<CancellationQuoteResponse>> getQuote(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_ORDER_ID_INVALID")
          String orderId) {
    UserContext actor = UserContextHolder.require();
    CancellationQuoteResponse quote =
        orderCancellationService.getQuote(actor.getUserId(), UUID.fromString(orderId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(quote));
  }

  @PostMapping("/{orderId}/cancellations")
  public ResponseEntity<ApiResponse<OrderCancellationResponse>> createCancellation(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_ORDER_ID_INVALID")
          String orderId,
      @RequestHeader(value = IDEMPOTENCY_KEY_HEADER, required = false) String idempotencyKey,
      @Valid @RequestBody(required = false) CreateOrderCancellationRequest request) {
    UserContext actor = UserContextHolder.require();
    CreateCancellationResult result =
        orderCancellationService.createCancellation(
            actor.getUserId(), UUID.fromString(orderId), idempotencyKey, request);
    HttpStatus status = result.completedImmediately() ? HttpStatus.OK : HttpStatus.ACCEPTED;
    ApiResponse<OrderCancellationResponse> body =
        ApiResponse.<OrderCancellationResponse>builder()
            .success(true)
            .status(status.value())
            .code("SUCCESS")
            .message("Order cancellation recorded")
            .data(result.cancellation())
            .build();
    return ResponseEntity.status(status).body(body);
  }

  @GetMapping("/{orderId}/cancellation")
  public ResponseEntity<ApiResponse<OrderCancellationResponse>> getCancellation(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "BOOKING_ORDER_ID_INVALID")
          String orderId) {
    UserContext actor = UserContextHolder.require();
    OrderCancellationResponse cancellation =
        orderCancellationService.getCancellation(actor.getUserId(), UUID.fromString(orderId));
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(ApiResponse.success(cancellation));
  }
}
