package com.tickeasy.notification.controller;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.notification.model.dto.TicketEmailReceiptResponse;
import com.tickeasy.notification.service.TicketEmailService;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Resend of the ticket email of an order of the signed-in buyer. */
@RestController
@RequestMapping("/api/v1/orders/{orderId}/ticket-emails")
@RequiredArgsConstructor
@Validated
public class OrderTicketEmailController {

  private final TicketEmailService ticketEmailService;

  /**
   * Queues the ticket email of a paid order again, to the contact email of the order. At most one
   * request per cooldown and five per hour for each order.
   *
   * @return HTTP 202 with the receipt and {@code nextAllowedAt}; 404 {@code
   *     NOTIFICATION_ORDER_NOT_FOUND}, 403 {@code NOTIFICATION_ORDER_ACCESS_DENIED}, 409 {@code
   *     NOTIFICATION_ORDER_NOT_PAID} or {@code NOTIFICATION_TICKETS_NOT_ISSUED}, 429 {@code
   *     NOTIFICATION_TICKET_EMAIL_RATE_LIMITED}, 503 {@code NOTIFICATION_BOOKING_UNAVAILABLE}
   */
  @PostMapping
  public ResponseEntity<ApiResponse<TicketEmailReceiptResponse>> resend(
      @PathVariable @Pattern(regexp = Patterns.UUID, message = "NOTIFICATION_ORDER_ID_INVALID")
          String orderId) {
    UserContext actor = UserContextHolder.require();
    TicketEmailReceiptResponse receipt =
        ticketEmailService.requestResend(actor.getUserId(), UUID.fromString(orderId));
    ApiResponse<TicketEmailReceiptResponse> body =
        ApiResponse.<TicketEmailReceiptResponse>builder()
            .success(true)
            .status(HttpStatus.ACCEPTED.value())
            .code("SUCCESS")
            .message("Ticket email queued")
            .data(receipt)
            .build();
    return ResponseEntity.status(HttpStatus.ACCEPTED).body(body);
  }
}
