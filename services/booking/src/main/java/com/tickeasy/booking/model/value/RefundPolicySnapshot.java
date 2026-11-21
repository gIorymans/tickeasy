package com.tickeasy.booking.model.value;

import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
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
  public static class Tier {
    private Integer minHoursBeforeSession;
    private Integer refundRateBp;
  }
}
