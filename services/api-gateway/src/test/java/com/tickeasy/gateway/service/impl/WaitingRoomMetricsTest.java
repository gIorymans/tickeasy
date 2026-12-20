package com.tickeasy.gateway.service.impl;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.EntryView;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.JoinResult;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.util.Map;
import org.junit.jupiter.api.Test;

class WaitingRoomMetricsTest {

  private static final String SESSION = "session-1";

  private final SimpleMeterRegistry registry = new SimpleMeterRegistry();
  private final WaitingRoomMetrics metrics = new WaitingRoomMetrics(registry);

  @Test
  void countsJoinsByWhatTheBuyerGot() {
    metrics.recordJoin(SESSION, new JoinResult("CREATED", entry("WAITING")));
    metrics.recordJoin(SESSION, new JoinResult("CREATED", entry("WAITING")));
    metrics.recordJoin(SESSION, new JoinResult("CREATED", entry("ADMITTED")));
    metrics.recordJoin(SESSION, new JoinResult("EXISTING", entry("WAITING")));
    metrics.recordJoin(SESSION, new JoinResult("SOLD_OUT", entry("SOLD_OUT")));

    assertThat(joins("queued")).isEqualTo(2);
    assertThat(joins("admitted")).isEqualTo(1);
    assertThat(joins("existing")).isEqualTo(1);
    assertThat(joins("sold_out")).isEqualTo(1);
  }

  @Test
  void countsAdmittedBuyersAndUsedPasses() {
    metrics.recordAdmitted(SESSION, 100);
    metrics.recordAdmitted(SESSION, 0);
    metrics.recordPassUsed(SESSION);

    assertThat(
            registry.get("tickeasy.waitingroom.admitted").tag("session", SESSION).counter().count())
        .isEqualTo(100);
    assertThat(
            registry
                .get("tickeasy.waitingroom.passes.used")
                .tag("session", SESSION)
                .counter()
                .count())
        .isEqualTo(1);
  }

  @Test
  void reportsOnlyTheSessionsOfTheLatestTick() {
    metrics.recordQueueLengths(Map.of(SESSION, 250L, "session-2", 3L));
    metrics.recordQueueLengths(Map.of(SESSION, 150L));

    assertThat(registry.get("tickeasy.waitingroom.queue").tag("session", SESSION).gauge().value())
        .isEqualTo(150);
    assertThat(registry.find("tickeasy.waitingroom.queue").tag("session", "session-2").gauge())
        .isNull();
  }

  private double joins(String result) {
    return registry
        .get("tickeasy.waitingroom.joins")
        .tags("session", SESSION, "result", result)
        .counter()
        .count();
  }

  private static EntryView entry(String status) {
    return new EntryView(
        status, "entry-1", SESSION, "account-1", null, null, null, null, null, null, false);
  }
}
