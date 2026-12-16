package com.tickeasy.gateway.scheduler;

import com.tickeasy.gateway.repository.WaitingRoomRedisRepository;
import com.tickeasy.gateway.service.impl.WaitingRoomMetrics;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * Admission controller of the waiting room. Every instance ticks once per second; the admission
 * script lets only one batch per session through each admission interval, so adding instances does
 * not speed up admission. Each tick also reports the queue length of every active session.
 */
@Slf4j
@Component
public class WaitingRoomAdmissionScheduler {

  private static final Duration TICK = Duration.ofSeconds(1);
  private static final int SESSION_CONCURRENCY = 16;

  private final WaitingRoomRedisRepository repository;
  private final WaitingRoomMetrics metrics;
  private Disposable task;

  public WaitingRoomAdmissionScheduler(
      WaitingRoomRedisRepository repository, WaitingRoomMetrics metrics) {
    this.repository = repository;
    this.metrics = metrics;
  }

  @EventListener(ApplicationReadyEvent.class)
  public void start() {
    task =
        Flux.interval(TICK)
            .onBackpressureDrop()
            .concatMap(tick -> admitActiveSessions())
            .subscribe();
  }

  @PreDestroy
  public void stop() {
    if (task != null) {
      task.dispose();
    }
  }

  private Mono<Void> admitActiveSessions() {
    return repository
        .findActiveSessions()
        .flatMap(sessionId -> admit(sessionId).then(queueLength(sessionId)), SESSION_CONCURRENCY)
        .collectMap(Map.Entry::getKey, Map.Entry::getValue)
        .doOnNext(metrics::recordQueueLengths)
        .then()
        .onErrorResume(
            e -> {
              log.warn("Waiting room admission tick failed", e);
              return Mono.empty();
            });
  }

  private Mono<Void> admit(String sessionId) {
    return repository
        .admitBatch(sessionId)
        .doOnNext(
            result -> {
              if ("ADMITTED".equals(result.outcome())) {
                metrics.recordAdmitted(sessionId, result.admitted());
                log.info(
                    "Admitted {} buyers from waiting room of session {}",
                    result.admitted(),
                    sessionId);
              } else if ("SOLD_OUT".equals(result.outcome())) {
                log.info("Closed waiting room queue of sold-out session {}", sessionId);
              }
            })
        .then()
        .onErrorResume(
            e -> {
              log.warn("Waiting room admission failed for session {}", sessionId, e);
              return Mono.empty();
            });
  }

  private Mono<Map.Entry<String, Long>> queueLength(String sessionId) {
    return repository
        .findSessionState(sessionId)
        .map(state -> Map.entry(sessionId, state.queueLength()))
        // A failed read only leaves the session out of this tick's gauge.
        .onErrorResume(e -> Mono.empty());
  }
}
