package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import java.time.Instant;
import java.util.List;

/** Settlement milestones derived from the event's session schedule. */
public final class SettlementMilestones {

  private static final String CANCELLED = "CANCELLED";

  private SettlementMilestones() {}

  /**
   * Milestone D: end of the last session that was not cancelled. Cancelled sessions do not count,
   * so D moves back when the last session is cancelled.
   *
   * @return null when there is no session left that was not cancelled
   */
  public static Instant lastActiveSessionEnd(List<CatalogEventPort.CatalogSessionInfo> sessions) {
    if (sessions == null) {
      return null;
    }
    Instant latest = null;
    for (CatalogEventPort.CatalogSessionInfo session : sessions) {
      if (!isCancelled(session)
          && session.endsAt() != null
          && (latest == null || session.endsAt().isAfter(latest))) {
        latest = session.endsAt();
      }
    }
    return latest;
  }

  public static boolean isCancelled(CatalogEventPort.CatalogSessionInfo session) {
    return CANCELLED.equalsIgnoreCase(session.status());
  }
}
