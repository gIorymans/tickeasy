package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse.Breakdown;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.FeePreviewService;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.exception.ErrorCode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/** Read-only estimate from the locked event fee or, before approval, the platform default. */
@Service
public class FeePreviewServiceImpl implements FeePreviewService {
  private static final BigDecimal BASIS_POINTS = BigDecimal.valueOf(10_000);
  private final EventAccessLoader loader;
  private final PlatformConfigRepository configs;
  private final FeeResolutionService feeResolver;

  @Autowired
  public FeePreviewServiceImpl(
      EventAccessLoader loader,
      PlatformConfigRepository configs,
      FeeResolutionService feeResolver) {
    this.loader = loader;
    this.configs = configs;
    this.feeResolver = feeResolver;
  }

  public FeePreviewServiceImpl(EventAccessLoader loader, PlatformConfigRepository configs) {
    this(loader, configs, new FeeResolutionServiceImpl(configs, null));
  }

  /** Computes fees per list price and per price tier; nothing is persisted. */
  @Override
  public FeePreviewResponse preview(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.loadForManager(organizationId, actorId, eventId);
    PlatformConfig config = configs.findByKey("FINANCE_DEFAULTS").orElse(null);
    boolean locked = event.getFeeLockedAt() != null && event.getFeeRateBp() != null;
    if (config == null
        || config.getGatewayPaymentFeeRateBp() == null
        || (!locked && config.getDefaultFeeRateBp() == null)) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }

    FeeResolutionService.ResolvedFee resolvedFee =
        feeResolver.resolveEffectiveFee(event, Instant.now());
    int platformRate = resolvedFee.feeRateBp();
    int gatewayRate = resolvedFee.gatewayPaymentFeeRateBp();

    List<Event.TicketClass> classes =
        event.getTicketClasses() == null ? List.of() : event.getTicketClasses();
    List<FeePreviewResponse.TicketTypeFee> ticketFees = new ArrayList<>();
    for (Event.TicketClass ticket : classes) {
      LocalizedText name = null;
      if (ticket.getName() != null) {
        name = new LocalizedText(ticket.getName().getVi(), ticket.getName().getEn());
      }
      List<Event.PriceTier> tiers =
          ticket.getPriceTiers() == null ? List.of() : ticket.getPriceTiers();
      List<FeePreviewResponse.PriceTierFee> tierFees = new ArrayList<>();
      for (Event.PriceTier tier : tiers) {
        Breakdown tierBreakdown = breakdown(tier.getPrice(), platformRate, gatewayRate);
        tierFees.add(
            new FeePreviewResponse.PriceTierFee(
                tier.getId().toHexString(), tier.getType(), tierBreakdown));
      }
      Breakdown ticketBreakdown = breakdown(ticket.getPrice(), platformRate, gatewayRate);
      ticketFees.add(
          new FeePreviewResponse.TicketTypeFee(
              ticket.getId().toHexString(), name, ticketBreakdown, List.copyOf(tierFees)));
    }
    return new FeePreviewResponse(
        "VND",
        platformRate,
        resolvedFee.feeSource(),
        locked,
        gatewayRate,
        config.getFinanceConfigVersion(),
        List.copyOf(ticketFees));
  }

  /** Fees are rounded half-up to whole VND; the platform fee is charged on the actual price. */
  private Breakdown breakdown(long price, int platformRate, int gatewayRate) {
    long platform = fee(price, platformRate);
    long gateway = fee(price, gatewayRate);
    return new Breakdown(price, platform, gateway, price - platform - gateway);
  }

  private long fee(long price, int rateBp) {
    BigDecimal weightedPrice = BigDecimal.valueOf(price).multiply(BigDecimal.valueOf(rateBp));
    BigDecimal roundedFee = weightedPrice.divide(BASIS_POINTS, 0, RoundingMode.HALF_UP);
    return roundedFee.longValueExact();
  }
}
