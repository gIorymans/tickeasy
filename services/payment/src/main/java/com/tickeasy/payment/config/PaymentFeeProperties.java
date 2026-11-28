package com.tickeasy.payment.config;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Gateway fee snapshot taken by payment transactions and refunds.
 *
 * @param gatewayPaymentFeeRateBp payment fee rate in basis points, 0 to 10000
 * @param gatewayRefundFeeRateBp refund fee rate in basis points, 0 to 10000
 * @param feeConfigVersion approved finance configuration version stored with the snapshot
 */
@Validated
@ConfigurationProperties(prefix = "tickeasy.payment.fee")
public record PaymentFeeProperties(
    @NotNull @Min(0) @Max(10_000) Integer gatewayPaymentFeeRateBp,
    @Min(0) @Max(10_000) Integer gatewayRefundFeeRateBp,
    @NotBlank @Size(max = 50) String feeConfigVersion) {

  public PaymentFeeProperties {
    if (gatewayRefundFeeRateBp == null) {
      gatewayRefundFeeRateBp = 0;
    }
  }
}
