package com.tickeasy.gateway.service.impl;

import com.tickeasy.gateway.config.WaitingRoomProperties;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.SessionSnapshot;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicReference;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * Polls one snapshot per session and interval for all SSE clients of that session on this instance,
 * so Redis load grows with the number of sessions rather than the number of open connections. Each
 * client derives its own position from the snapshot and its queue sequence.
 */
@Slf4j
@Component
public class WaitingRoomSessionMonitor {

  private final WaitingRoomRedisRepository repository;
  private final WaitingRoomProperties properties;
  private final Map<String, Flux<SessionSnapshot>> monitors = new ConcurrentHashMap<>();

  public WaitingRoomSessionMonitor(
      WaitingRoomRedisRepository repository, WaitingRoomProperties properties) {
    this.repository = repository;
    this.properties = properties;
  }

  /**
   * Returns the shared snapshot stream of a session. Polling starts with the first subscriber and
   * stops when the last one cancels.
   *
   * @param sessionId event session id
   * @return snapshots, one per event interval
   */
  public Flux<SessionSnapshot> snapshots(String sessionId) {
    return monitors.computeIfAbsent(sessionId, this::createMonitor);
  }

  private Flux<SessionSnapshot> createMonitor(String sessionId) {
    AtomicReference<Flux<SessionSnapshot>> self = new AtomicReference<>();
    Flux<SessionSnapshot> monitor =
        Flux.interval(Duration.ZERO, properties.getEventInterval())
            .onBackpressureDrop()
            .concatMap(tick -> poll(sessionId))
            // Remove only this instance: a newer monitor may already be registered for the session.
            .doFinally(signal -> monitors.remove(sessionId, self.get()))
            .replay(1)
            .refCount();
    self.set(monitor);
    return monitor;
  }

  private Mono<SessionSnapshot> poll(String sessionId) {
    return repository
        .findSessionSnapshot(sessionId)
        .onErrorResume(
            e -> {
              // Skip one tick rather than closing every stream of the session.
              log.warn("Waiting room snapshot unavailable for session {}", sessionId, e);
              return Mono.empty();
            });
  }
}
