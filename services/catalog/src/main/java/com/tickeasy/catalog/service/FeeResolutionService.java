package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.FeeSource;
import java.time.Instant;

/** Resolves effective platform fees according to overrides and lock policies. */
public interface FeeResolutionService {

  /** Resolved platform fee parameters for an event. */
  record ResolvedFee(int feeRateBp, FeeSource feeSource, int gatewayPaymentFeeRateBp) {}

  /**
   * Calculates the platform fee rate for an event at the given instant.
   *
   * @param event the event to evaluate
   * @param at the reference instant
   * @return the resolved fee details
   */
  ResolvedFee resolveEffectiveFee(Event event, Instant at);
}
