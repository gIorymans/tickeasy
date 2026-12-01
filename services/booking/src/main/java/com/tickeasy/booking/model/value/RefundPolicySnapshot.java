package com.tickeasy.booking.model.value;

import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Refund policy stored as jsonb on events and orders. Hibernate decides whether a loaded row
 * changed by comparing this value with the copy it took at load time, so it needs value equality:
 * without it every read looked changed and rewrote the row (phase 7 load test, 2026-11-30).
 */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode
public class RefundPolicySnapshot {
  private String type;
  private String version;
  private String configVersion;
  private List<Tier> tiers;

  @Getter
  @Setter
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  @EqualsAndHashCode
  public static class Tier {
    private Integer minHoursBeforeSession;
    private Integer refundRateBp;
  }
}
