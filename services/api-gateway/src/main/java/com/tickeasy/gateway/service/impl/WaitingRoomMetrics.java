package com.tickeasy.gateway.service.impl;

import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.JoinResult;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.MultiGauge;
import io.micrometer.core.instrument.Tags;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Waiting room meters, exported to SigNoz with the other gateway metrics. Every meter is tagged
 * with the session, so a dashboard can follow one sale:
 *
 * <ul>
 *   <li>{@code tickeasy.waitingroom.joins}: join requests by {@code result} ({@code queued}, {@code
 *       admitted} straight away, {@code existing} entry returned, {@code sold_out}).
 *   <li>{@code tickeasy.waitingroom.admitted}: buyers let out of the queue by admission batches.
 *   <li>{@code tickeasy.waitingroom.passes.used}: queue passes spent on a reservation.
 *   <li>{@code tickeasy.waitingroom.queue}: buyers waiting now. Every gateway instance reports the
 *       same Redis value, so aggregate it with max, never sum.
 * </ul>
 */
@Component
public class WaitingRoomMetrics {

  private static final String SESSION_TAG = "session";

  private final MeterRegistry registry;
  private final MultiGauge queueGauge;

  public WaitingRoomMetrics(MeterRegistry registry) {
    this.registry = registry;
    this.queueGauge =
        MultiGauge.builder("tickeasy.waitingroom.queue")
            .description("Buyers waiting in the queue of a session")
            .baseUnit("buyers")
            .register(registry);
  }

  /** Counts one join request by what the buyer got back. */
  void recordJoin(String sessionId, JoinResult result) {
    counter("tickeasy.waitingroom.joins", sessionId, "result", joinResult(result)).increment();
  }

  /** Counts the buyers one admission batch let through. */
  public void recordAdmitted(String sessionId, int admitted) {
    if (admitted > 0) {
      counter("tickeasy.waitingroom.admitted", sessionId).increment(admitted);
    }
  }

  /** Counts a queue pass spent on a reservation. */
  void recordPassUsed(String sessionId) {
    counter("tickeasy.waitingroom.passes.used", sessionId).increment();
  }

  /**
   * Replaces the queue lengths reported for the active sessions. A session missing from the map
   * stops being reported.
   */
  public void recordQueueLengths(Map<String, Long> queueLengths) {
    List<MultiGauge.Row<?>> rows =
        queueLengths.entrySet().stream()
            .<MultiGauge.Row<?>>map(
                e -> MultiGauge.Row.of(Tags.of(SESSION_TAG, e.getKey()), e.getValue()))
            .toList();
    queueGauge.register(rows, true);
  }

  private Counter counter(String name, String sessionId, String... tags) {
    return Counter.builder(name).tags(Tags.of(SESSION_TAG, sessionId).and(tags)).register(registry);
  }

  private static String joinResult(JoinResult result) {
    if (!result.created()) {
      return "EXISTING".equals(result.outcome()) ? "existing" : "sold_out";
    }
    return "WAITING".equals(result.entry().status()) ? "queued" : "admitted";
  }
}
