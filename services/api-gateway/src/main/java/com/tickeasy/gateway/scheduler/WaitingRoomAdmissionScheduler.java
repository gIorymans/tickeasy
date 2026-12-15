package com.tickeasy.gateway.scheduler;

import com.tickeasy.gateway.repository.WaitingRoomRedisRepository;
import jakarta.annotation.PreDestroy;
import java.time.Duration;
import java.util.Collections;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * Admission controller of the waiting room. Every instance ticks once per second; the admission
 * script lets only one batch per session through each admission interval, and no more than the
 * platform budget across sessions, so adding instances does not speed up admission.
 */
@Slf4j
@Component
public class WaitingRoomAdmissionScheduler {

  private static final Duration TICK = Duration.ofSeconds(1);
  private static final int SESSION_CONCURRENCY = 16;

  private final WaitingRoomRedisRepository repository;
  private Disposable task;

  public WaitingRoomAdmissionScheduler(WaitingRoomRedisRepository repository) {
    this.repository = repository;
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
        .collectList()
        // Set members come back in a stable order; shuffling keeps the same sessions from taking
        // the platform budget first in every window.
        .flatMapMany(
            sessions -> {
              Collections.shuffle(sessions);
              return Flux.fromIterable(sessions);
            })
        .flatMap(this::admit, SESSION_CONCURRENCY)
        .then()
        .onErrorResume(
            e -> {
              log.warn("Waiting room admission tick failed", e);
              return Mono.empty();
            });
  }

  private Mono<Void> admit(String sessionId) {
    // The draw moves into the queue one chunk per script, so Redis serves other requests between
    // chunks; the session gets no admission until the last chunk is in.
    return Mono.defer(() -> repository.admitBatch(sessionId))
        .repeat()
        .takeUntil(result -> !"SHUFFLING".equals(result.outcome()))
        .last()
        .doOnNext(
            result -> {
              if ("ADMITTED".equals(result.outcome())) {
                log.info(
                    "Admitted {} buyers from waiting room of session {}",
                    result.admitted(),
                    sessionId);
              } else if ("SOLD_OUT".equals(result.outcome())) {
                log.info("Closed waiting room queue of sold-out session {}", sessionId);
              } else if ("CANCELLED".equals(result.outcome())) {
                log.info("Closed waiting room queue of cancelled session {}", sessionId);
              }
            })
        .then()
        .onErrorResume(
            e -> {
              log.warn("Waiting room admission failed for session {}", sessionId, e);
              return Mono.empty();
            });
  }
}
