package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import java.time.Instant;

/** Administrator view of the platform default finance and commission fee configuration. */
public record DefaultFeeRateResponse(
    Integer defaultFeeRateBp,
    Integer gatewayPaymentFeeRateBp,
    Integer buyerCancellationMaxRefundRateBp,
    Integer settlementAfterDays,
    Integer payoutDueDays,
    String currency,
    String financeConfigVersion,
    String updatedBy,
    Instant updatedAt) {

  /** Maps a {@link PlatformConfig} document to its API response representation. */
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
        config.getSettlementAfterDays(),
        config.getPayoutDueDays(),
        config.getCurrency(),
        config.getFinanceConfigVersion(),
        actor,
        config.getUpdatedAt());
  }
}
