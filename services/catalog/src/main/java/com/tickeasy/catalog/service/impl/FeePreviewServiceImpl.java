package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse.Breakdown;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.FeePreviewService;
import com.tickeasy.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Read-only estimate from the locked event fee or, before approval, the platform default. */
@Service
@RequiredArgsConstructor
public class FeePreviewServiceImpl implements FeePreviewService {
  private static final BigDecimal BASIS_POINTS = BigDecimal.valueOf(10_000);
  private final EventServiceSupport support;
  private final PlatformConfigRepository configs;

  /** Computes fees per list price and per price tier; nothing is persisted. */
  @Override
  public FeePreviewResponse preview(String org, String eventId) {
    Event event = support.authorizedManager(org, eventId);
    PlatformConfig config = configs.findByKey("FINANCE_DEFAULTS").orElse(null);
    boolean locked = event.getFeeLockedAt() != null && event.getFeeRateBp() != null;
    if (config == null
        || config.getGatewayPaymentFeeRateBp() == null
        || (!locked && config.getDefaultFeeRateBp() == null)) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }
    int platformRate = locked ? event.getFeeRateBp() : config.getDefaultFeeRateBp();
    int gatewayRate = config.getGatewayPaymentFeeRateBp();
    List<Event.TicketClass> classes =
        event.getTicketClasses() == null ? List.of() : event.getTicketClasses();
    return new FeePreviewResponse(
        "VND",
        platformRate,
        locked ? event.getFeeSource() : Event.FeeSource.PLATFORM_DEFAULT,
        locked,
        gatewayRate,
        config.getFinanceConfigVersion(),
        classes.stream()
            .map(
                ticket ->
                    new FeePreviewResponse.TicketTypeFee(
                        ticket.getId().toHexString(),
                        ticket.getName(),
                        breakdown(ticket.getPrice(), platformRate, gatewayRate),
                        (ticket.getPriceTiers() == null
                                ? List.<Event.PriceTier>of()
                                : ticket.getPriceTiers())
                            .stream()
                                .map(
                                    tier ->
                                        new FeePreviewResponse.PriceTierFee(
                                            tier.getId().toHexString(),
                                            tier.getType(),
                                            breakdown(tier.getPrice(), platformRate, gatewayRate)))
                                .toList()))
            .toList());
  }

  /** Fees are rounded half-up to whole VND; the platform fee is charged on the actual price. */
  private Breakdown breakdown(long price, int platformRate, int gatewayRate) {
    long platform = fee(price, platformRate);
    long gateway = fee(price, gatewayRate);
    return new Breakdown(price, platform, gateway, price - platform - gateway);
  }

  private long fee(long price, int rateBp) {
    return BigDecimal.valueOf(price)
        .multiply(BigDecimal.valueOf(rateBp))
        .divide(BASIS_POINTS, 0, RoundingMode.HALF_UP)
        .longValueExact();
  }
}
