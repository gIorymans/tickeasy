package com.tickeasy.analytics.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

@JsonIgnoreProperties(ignoreUnknown = true)
public record OrderPaidPayload(
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orderId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String catalogEventId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String orgId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String sessionId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
        Integer sessionNo,
    @NotNull(message = "VALIDATION_ERROR") Instant sessionStartAt,
    @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR") String voucherId,
    @NotBlank(message = "VALIDATION_ERROR")
        @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
        String paymentTransactionId,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long subtotalAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long organizerDiscountAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long platformDiscountAmount,
    @Min(value = 0, message = "VALIDATION_ERROR") Long platformSubsidyAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long payableAmount,
    @NotNull(message = "VALIDATION_ERROR")
        @Min(value = 0, message = "VALIDATION_ERROR")
        @Max(value = 10000, message = "VALIDATION_ERROR")
        Integer platformFeeRateBp,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long platformFeeAmount,
    @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
        Long gatewayPaymentFeeAmount,
    @NotBlank(message = "VALIDATION_ERROR") @Size(max = 50, message = "VALIDATION_ERROR")
        String feeConfigVersion,
    @NotBlank(message = "VALIDATION_ERROR") @Pattern(regexp = "^VND$", message = "VALIDATION_ERROR")
        String currency,
    @NotNull(message = "VALIDATION_ERROR") Instant paidAt,
    @Valid List<OrderPaidItemPayload> items) {

  @JsonIgnoreProperties(ignoreUnknown = true)
  public record OrderPaidItemPayload(
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String orderItemId,
      @NotBlank(message = "VALIDATION_ERROR")
          @Pattern(regexp = Patterns.UUID, message = "VALIDATION_ERROR")
          String ticketTypeId,
      @NotBlank(message = "VALIDATION_ERROR") @Size(max = 100, message = "VALIDATION_ERROR")
          String ticketTypeName,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 1, message = "VALIDATION_ERROR")
          Integer quantity,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long listPrice,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long salePrice,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long discountAllocated,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long paidPrice,
      @NotNull(message = "VALIDATION_ERROR") @Min(value = 0, message = "VALIDATION_ERROR")
          Long platformFeeAmount) {}
}
