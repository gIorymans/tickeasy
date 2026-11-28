package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.entity.Settlement;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface SettlementCalculationService {

  Optional<Settlement> calculateForEvent(UUID eventId, Instant payoutDueAt);

  Optional<Settlement> tryCalculateIfEligible(UUID eventId);
}
