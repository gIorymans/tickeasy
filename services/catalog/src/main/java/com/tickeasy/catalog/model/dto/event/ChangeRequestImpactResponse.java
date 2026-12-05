package com.tickeasy.catalog.model.dto.event;

import java.time.Instant;
import java.util.List;

/**
 * Tickets already sold in the sessions a change request touches. Counts cover orders that have been
 * paid at least once, as Booking reports them.
 */
public record ChangeRequestImpactResponse(
    long orderCount, long ticketCount, List<SessionImpact> sessions) {

  public record SessionImpact(
      String sessionId, Integer sessionNo, Instant startsAt, long orderCount, long ticketCount) {}
}
