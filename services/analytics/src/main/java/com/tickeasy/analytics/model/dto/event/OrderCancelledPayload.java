package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderCancelledPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orgId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String sessionId,
    @Pattern(regexp = "^CANCELLED$", message = "VALIDATION_ERROR") String orderStatus,
    @Pattern(
            regexp = "^(NONE|PENDING|PARTIALLY_REFUNDED|FULLY_REFUNDED)$",
            message = "VALIDATION_ERROR")
        String refundStatus,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(
            regexp = "^(PAYMENT_FAILED|PAYMENT_EXPIRED|BUYER_CANCELLED)$",
            message = "VALIDATION_ERROR")
        String cancellationReasonType,
    @NotNull(message = "VALIDATION_ERROR") Boolean wasPaid,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String voucherId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String paymentTransactionId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String orderCancellationId,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String refundId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long payableAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long refundedAmount,
    @Min(value = 0, message = "VALIDATION_ERROR") Long totalRefundedAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long retainedAmount,
    @Min(value = 0, message = "VALIDATION_ERROR") Long platformFeeAmount,
    @Min(value = 0, message = "VALIDATION_ERROR") Long gatewayPaymentFeeAmount,
    @Min(value = 0, message = "VALIDATION_ERROR") Long gatewayRefundFeeAmount,
    @Size(max = 50, message = "VALIDATION_ERROR") String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant cancelledAt,
    @Valid List<OrderCancelledItemPayload> items) {

  public static final String REASON_PAYMENT_FAILED = "PAYMENT_FAILED";
  public static final String REASON_PAYMENT_EXPIRED = "PAYMENT_EXPIRED";
  public static final String REASON_BUYER_CANCELLED = "BUYER_CANCELLED";

  @JsonIgnoreProperties(ignoreUnknown = true)
  public record OrderCancelledItemPayload(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orderItemId,
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String ticketTypeId,
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = "^(NUMBERED|GA)$", message = "VALIDATION_ERROR")
          String seatType,
      String seatId) {}
}
