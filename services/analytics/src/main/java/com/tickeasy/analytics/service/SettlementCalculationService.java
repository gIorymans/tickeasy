package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.service.support.SettlementNameResolver;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface SettlementCalculationService {

  Optional<Settlement> calculateForEvent(UUID eventId, Instant payoutDueAt);

  Optional<Settlement> calculateForEvent(
      UUID eventId, Instant payoutDueAt, SettlementNameResolver.SettlementNames resolvedNames);

  SettlementNameResolver.SettlementNames resolveMissingNames(UUID eventId);

  Optional<Settlement> tryCalculateIfEligible(UUID eventId);

  /**
   * Fills milestone D on settlements calculated before it was stored, reading the session schedule
   * from Catalog. A settlement whose sessions cannot be read is left for the next run.
   *
   * @return number of settlements filled
   */
  int backfillLastSessionEnds();

  /**
   * Splits the gross ticket sales lines of open settlements by ticket class when the split adds up,
   * without recalculating amounts or notifying anyone. Each settlement is tried once per run of the
   * service.
   *
   * @return number of settlements whose lines were split
   */
  int backfillTicketClassLines();
}
