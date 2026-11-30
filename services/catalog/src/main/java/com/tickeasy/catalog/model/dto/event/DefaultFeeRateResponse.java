package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import java.time.Instant;

public record DefaultFeeRateResponse(
    Integer defaultFeeRateBp,
    Integer gatewayPaymentFeeRateBp,
    Integer buyerCancellationMaxRefundRateBp,
    String currency,
    String financeConfigVersion,
    String updatedBy,
    Instant updatedAt) {

  public static DefaultFeeRateResponse fromEntity(PlatformConfig config) {
    if (config == null) {
      return null;
    }
    String actor =
        config.getUpdatedByUserId() != null
            ? config.getUpdatedByUserId().toString()
            : (config.getUpdatedBy() != null ? config.getUpdatedBy().toHexString() : null);
    return new DefaultFeeRateResponse(
        config.getDefaultFeeRateBp(),
        config.getGatewayPaymentFeeRateBp(),
        config.getBuyerCancellationMaxRefundRateBp(),
        config.getCurrency(),
        config.getFinanceConfigVersion(),
        actor,
        config.getUpdatedAt());
  }
}
