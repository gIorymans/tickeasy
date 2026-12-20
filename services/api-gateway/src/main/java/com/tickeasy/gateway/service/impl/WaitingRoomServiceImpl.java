package com.tickeasy.gateway.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.gateway.config.WaitingRoomProperties;
import com.tickeasy.gateway.model.dto.request.WaitingRoomAlertRequest;
import com.tickeasy.gateway.model.dto.response.WaitingRoomAlertResponse;
import com.tickeasy.gateway.model.dto.response.WaitingRoomEntryResponse;
import com.tickeasy.gateway.model.dto.response.WaitingRoomSessionResponse;
import com.tickeasy.gateway.model.enums.WaitingRoomEntryStatus;
import com.tickeasy.gateway.model.enums.WaitingRoomMode;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.EntryView;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.SessionSnapshot;
import com.tickeasy.gateway.repository.WaitingRoomRedisRepository.SessionState;
import com.tickeasy.gateway.service.WaitingRoomService;
import jakarta.annotation.PostConstruct;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Slf4j
@Service
public class WaitingRoomServiceImpl implements WaitingRoomService {

  private static final Pattern SESSION_ID_PATTERN = Pattern.compile("^[A-Za-z0-9-]{1,64}$");

  private final WaitingRoomRedisRepository repository;
  private final WaitingRoomSessionMonitor sessionMonitor;
  private final WaitingRoomProperties properties;
  private final WaitingRoomMetrics metrics;

  public WaitingRoomServiceImpl(
      WaitingRoomRedisRepository repository,
      WaitingRoomSessionMonitor sessionMonitor,
      WaitingRoomProperties properties,
      WaitingRoomMetrics metrics) {
    this.repository = repository;
    this.sessionMonitor = sessionMonitor;
    this.properties = properties;
    this.metrics = metrics;
  }

  @PostConstruct
  void validateProperties() {
    if (properties.getAdmissionBatchSize() < 1
        || properties.getGlobalAdmissionBatchSize() < 1
        || properties.getAdmissionInterval().toMillis() < 1
        || properties.getEventInterval().toMillis() < 1) {
      throw new IllegalStateException(
          "Waiting room needs a positive admission batch size, global admission batch size,"
              + " admission interval and event interval");
    }
    if (properties.getAdmittedEntryTtl().compareTo(properties.getPassTtl()) < 0) {
      throw new IllegalStateException("Waiting room admitted-entry-ttl must not be below pass-ttl");
    }
    if (properties.getPreQueueWindow().isNegative()
        || presenceRefresh().compareTo(Duration.ofSeconds(1)) < 0) {
      throw new IllegalStateException(
          "Waiting room needs a non-negative pre-queue-window and a presence-timeout of at least"
              + " 4 seconds");
    }
    if (properties.getAlertRecoveryHold().isNegative()
        || properties.getAlertRecoveryHold().compareTo(properties.getAlertExpiry()) > 0) {
      throw new IllegalStateException(
          "Waiting room alert-recovery-hold must be between zero and alert-expiry");
    }
    if (!StringUtils.hasText(properties.getWebhookSecret())) {
      log.warn("Waiting room webhook secret is not set; SigNoz alerts will be rejected");
    }
  }

  @Override
  public Mono<EntryResult> createEntry(String accountId, String sessionId) {
    return guard(repository.join(sessionId, accountId), "join for session " + sessionId)
        .doOnNext(result -> metrics.recordJoin(sessionId, result))
        .map(
            result -> {
              if (result.notOpen()) {
                throw new BusinessException(ErrorCode.WAITING_ROOM_NOT_OPEN);
              }
              WaitingRoomEntryResponse entry = toResponse(result.entry());
              if (result.created()) {
                log.info(
                    "Account {} joined waiting room of session {} as {}",
                    accountId,
                    sessionId,
                    entry.getStatus());
              }
              return new EntryResult(entry, result.created());
            });
  }

  @Override
  public Mono<WaitingRoomEntryResponse> getEntry(String accountId, String entryId) {
    return findOwnedEntry(accountId, entryId)
        .flatMap(
            view ->
                statusOf(view).isTerminal()
                    ? Mono.just(view)
                    : touchPresence(entryId).thenReturn(view))
        .map(this::toResponse);
  }

  @Override
  public Flux<ServerSentEvent<WaitingRoomEntryResponse>> streamEntryEvents(
      String accountId, String entryId) {
    return findOwnedEntry(accountId, entryId)
        .flatMapMany(initial -> Flux.concat(Mono.just(initial), followUpdates(initial)))
        .take(properties.getEventStreamTimeout())
        .map(view -> toEvent(toResponse(view)));
  }

  @Override
  public Mono<WaitingRoomSessionResponse> updateMode(
      String accountId, String sessionId, WaitingRoomMode mode) {
    if (!SESSION_ID_PATTERN.matcher(sessionId).matches()) {
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_SESSION_ID_INVALID));
    }
    return guard(repository.updateMode(sessionId, mode, accountId), "mode update for " + sessionId)
        .doOnNext(
            state ->
                log.info(
                    "Account {} set waiting room of session {} to {}", accountId, sessionId, mode))
        .map(state -> toSessionResponse(sessionId, state));
  }

  @Override
  public Mono<WaitingRoomSessionResponse> getSessionState(String sessionId) {
    if (!SESSION_ID_PATTERN.matcher(sessionId).matches()) {
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_SESSION_ID_INVALID));
    }
    return guard(repository.findSessionState(sessionId), "state read for " + sessionId)
        .map(state -> toSessionResponse(sessionId, state));
  }

  @Override
  public Mono<WaitingRoomAlertResponse> handleAlert(
      String authorization, WaitingRoomAlertRequest request) {
    if (!StringUtils.hasText(properties.getWebhookSecret())) {
      log.error("Rejected waiting room alert: WAITING_ROOM_WEBHOOK_SECRET is not configured");
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_WEBHOOK_NOT_CONFIGURED));
    }
    if (!isValidWebhookSecret(authorization)) {
      log.warn("Rejected waiting room alert with a missing or invalid secret");
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_WEBHOOK_UNAUTHORIZED));
    }
    int alertCount = countAlerts(request);
    List<AlertSignal> signals = toSignals(request);
    return Flux.fromIterable(signals)
        .concatMap(
            signal ->
                guard(
                        repository.recordAlert(signal.sessionId(), signal.key(), signal.firing()),
                        "alert " + signal.key())
                    .doOnSuccess(
                        ignored ->
                            log.info(
                                "Waiting room alert {} {} for {}",
                                signal.key(),
                                signal.firing() ? "firing" : "resolved",
                                signal.sessionId() == null
                                    ? "all sessions"
                                    : "session " + signal.sessionId())))
        .then(
            Mono.fromSupplier(
                () ->
                    WaitingRoomAlertResponse.builder()
                        .processedAlerts(signals.size())
                        .skippedAlerts(alertCount - signals.size())
                        .build()));
  }

  @Override
  public Mono<Boolean> hasAdmission(String accountId, String sessionId, String passId) {
    if (!SESSION_ID_PATTERN.matcher(sessionId).matches()) {
      return Mono.just(true);
    }
    return guard(
        repository.hasAdmission(sessionId, accountId, passId),
        "admission check for session " + sessionId);
  }

  @Override
  public Mono<Void> consumePass(String accountId, String sessionId, String passId) {
    return repository
        .consumePass(sessionId, accountId, passId)
        .doOnNext(
            consumed -> {
              if (consumed) {
                metrics.recordPassUsed(sessionId);
                log.info("Account {} used its queue pass for session {}", accountId, sessionId);
              }
            })
        .then()
        .onErrorResume(
            e -> {
              // The hold already succeeded; the pass still expires with its TTL.
              log.warn("Waiting room could not consume a pass of session {}", sessionId, e);
              return Mono.empty();
            });
  }

  private Mono<EntryView> findOwnedEntry(String accountId, String entryId) {
    if (!isUuid(entryId)) {
      return Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_ENTRY_NOT_FOUND));
    }
    // Another buyer's entry is reported as missing so entry ids cannot be probed.
    return guard(repository.findEntry(entryId), "read of entry " + entryId)
        .filter(view -> accountId.equals(view.accountId()))
        .switchIfEmpty(Mono.error(new BusinessException(ErrorCode.WAITING_ROOM_ENTRY_NOT_FOUND)));
  }

  /**
   * Turns Redis and script failures into {@code WAITING_ROOM_UNAVAILABLE} so clients can tell a
   * storage outage from a bug, and logs the cause with its stack trace.
   */
  private static <T> Mono<T> guard(Mono<T> operation, String action) {
    return operation.onErrorMap(
        e -> !(e instanceof BusinessException),
        e -> {
          log.error(
              "Waiting room {} failed with {}",
              action,
              ErrorCode.WAITING_ROOM_UNAVAILABLE.getCode(),
              e);
          return new BusinessException(ErrorCode.WAITING_ROOM_UNAVAILABLE);
        });
  }

  /**
   * Follows a waiting entry until it reaches a final state. The open stream also keeps the buyer
   * present (booking-reservation-business.md 4.5), so it touches the presence key well within the
   * timeout.
   */
  private Flux<EntryView> followUpdates(EntryView initial) {
    if (statusOf(initial).isTerminal()) {
      return Flux.empty();
    }
    AtomicReference<EntryView> current = new AtomicReference<>(initial);
    Flux<EntryView> updates =
        sessionMonitor
            .snapshots(initial.sessionId())
            .concatMap(snapshot -> nextView(current.get(), snapshot))
            .doOnNext(current::set);
    Flux<EntryView> presence =
        Flux.interval(Duration.ZERO, presenceRefresh())
            .onBackpressureDrop()
            .concatMap(tick -> touchPresence(initial.entryId()))
            .cast(EntryView.class);
    return Flux.merge(updates, presence).takeUntil(view -> statusOf(view).isTerminal());
  }

  private Duration presenceRefresh() {
    return properties.getPresenceTimeout().dividedBy(4);
  }

  private Mono<Void> touchPresence(String entryId) {
    return repository
        .touchPresence(entryId)
        .onErrorResume(
            e -> {
              // The next refresh retries well within the presence timeout.
              log.warn("Waiting room could not refresh the presence of entry {}", entryId, e);
              return Mono.empty();
            });
  }

  /**
   * Works out the entry state from the shared session snapshot. Before the sale start the draw has
   * not been made, so an entry in it stays as it is. Entries leave the queue in sequence order, so
   * an entry above the snapshot head is still waiting at position {@code seq - head}; otherwise it
   * has left, or has just been drawn into the queue, and the entry itself tells its state.
   */
  private Mono<EntryView> nextView(EntryView view, SessionSnapshot snapshot) {
    if (statusOf(view) == WaitingRoomEntryStatus.PRE_QUEUE && snapshot.beforeSaleStart()) {
      return Mono.just(view.withSnapshot(null, snapshot));
    }
    long head = snapshot.head();
    if (view.seq() != null && view.seq() > head) {
      return Mono.just(view.withSnapshot(view.seq() - head, snapshot));
    }
    return repository
        .findEntry(view.entryId())
        .defaultIfEmpty(
            new EntryView(
                WaitingRoomEntryStatus.EXPIRED.name(),
                view.entryId(),
                view.sessionId(),
                view.accountId(),
                null,
                view.seq(),
                null,
                null,
                snapshot.remainingTickets(),
                snapshot.saleStartAtMillis(),
                snapshot.salesPaused()))
        .onErrorResume(
            e -> {
              // Skip one tick instead of breaking the stream; the next snapshot retries the read.
              log.warn(
                  "Waiting room read of entry {} failed with {}",
                  view.entryId(),
                  ErrorCode.WAITING_ROOM_UNAVAILABLE.getCode(),
                  e);
              return Mono.empty();
            });
  }

  private WaitingRoomEntryResponse toResponse(EntryView view) {
    WaitingRoomEntryStatus status = statusOf(view);
    boolean waiting = status == WaitingRoomEntryStatus.WAITING && view.position() != null;
    boolean admitted = status == WaitingRoomEntryStatus.ADMITTED;
    return WaitingRoomEntryResponse.builder()
        .entryId(view.entryId())
        .sessionId(view.sessionId())
        .status(status)
        .position(waiting ? view.position() : null)
        .estimatedWaitSeconds(waiting ? estimateWaitSeconds(view.position()) : null)
        .remainingTickets(view.remainingTickets())
        .passId(admitted ? view.passId() : null)
        .passExpiresAt(
            admitted && view.passExpiresAtMillis() != null
                ? Instant.ofEpochMilli(view.passExpiresAtMillis())
                : null)
        .saleStartAt(
            view.saleStartAtMillis() != null
                ? Instant.ofEpochMilli(view.saleStartAtMillis())
                : null)
        .salesPaused(view.salesPaused())
        .build();
  }

  /** Assumes every batch admits a full {@code admissionBatchSize} once per admission interval. */
  private long estimateWaitSeconds(long position) {
    long batchSize = properties.getAdmissionBatchSize();
    long batchesAhead = (position + batchSize - 1) / batchSize;
    return batchesAhead * properties.getAdmissionInterval().toSeconds();
  }

  private static ServerSentEvent<WaitingRoomEntryResponse> toEvent(
      WaitingRoomEntryResponse response) {
    String type =
        response.getStatus() == WaitingRoomEntryStatus.WAITING
            ? "POSITION_UPDATE"
            : response.getStatus().name();
    return ServerSentEvent.builder(response).event(type).build();
  }

  private static WaitingRoomSessionResponse toSessionResponse(
      String sessionId, SessionState state) {
    return WaitingRoomSessionResponse.builder()
        .sessionId(sessionId)
        .mode(state.mode())
        .enabled(state.enabled())
        .queueLength(state.queueLength())
        .activeSessionAlerts(state.activeSessionAlerts())
        .activeGlobalAlerts(state.activeGlobalAlerts())
        .remainingTickets(state.remainingTickets())
        .eventWaitingRoomEnabled(state.eventWaitingRoomEnabled())
        .build();
  }

  private static WaitingRoomEntryStatus statusOf(EntryView view) {
    return WaitingRoomEntryStatus.valueOf(view.status());
  }

  private boolean isValidWebhookSecret(String authorization) {
    String expected = properties.getWebhookSecret();
    if (!StringUtils.hasText(expected) || !StringUtils.hasText(authorization)) {
      return false;
    }
    String provided = null;
    if (authorization.startsWith("Bearer ")) {
      provided = authorization.substring(7);
    } else if (authorization.startsWith("Basic ")) {
      // A SigNoz webhook channel set up with Basic auth carries the secret as the password.
      try {
        String credentials =
            new String(
                Base64.getDecoder().decode(authorization.substring(6)), StandardCharsets.UTF_8);
        int separator = credentials.indexOf(':');
        provided = separator >= 0 ? credentials.substring(separator + 1) : null;
      } catch (IllegalArgumentException e) {
        return false;
      }
    }
    return provided != null
        && MessageDigest.isEqual(
            provided.getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8));
  }

  private static int countAlerts(WaitingRoomAlertRequest request) {
    return request.getAlerts() == null || request.getAlerts().isEmpty()
        ? 1
        : request.getAlerts().size();
  }

  private static List<AlertSignal> toSignals(WaitingRoomAlertRequest request) {
    List<AlertSignal> signals = new ArrayList<>();
    if (request.getAlerts() == null || request.getAlerts().isEmpty()) {
      addSignal(signals, request.getStatus(), request.getAlert(), request.getSessionId());
      return signals;
    }
    for (WaitingRoomAlertRequest.Alert alert : request.getAlerts()) {
      Map<String, String> labels = alert.getLabels() == null ? Map.of() : alert.getLabels();
      String key =
          StringUtils.hasText(alert.getFingerprint())
              ? alert.getFingerprint()
              : labels.get("alertname");
      String status =
          StringUtils.hasText(alert.getStatus()) ? alert.getStatus() : request.getStatus();
      addSignal(signals, status, key, labels.get("sessionId"));
    }
    return signals;
  }

  private static void addSignal(
      List<AlertSignal> signals, String status, String key, String sessionId) {
    boolean firing = "firing".equalsIgnoreCase(status);
    if (!StringUtils.hasText(key) || (!firing && !"resolved".equalsIgnoreCase(status))) {
      log.warn("Skipped waiting room alert {} with status {}", key, status);
      return;
    }
    if (StringUtils.hasText(sessionId) && !SESSION_ID_PATTERN.matcher(sessionId).matches()) {
      log.warn("Skipped waiting room alert {} with invalid sessionId", key);
      return;
    }
    signals.add(new AlertSignal(StringUtils.hasText(sessionId) ? sessionId : null, key, firing));
  }

  private static boolean isUuid(String value) {
    try {
      UUID.fromString(value);
      return value.length() == 36;
    } catch (IllegalArgumentException e) {
      return false;
    }
  }

  private record AlertSignal(String sessionId, String key, boolean firing) {}
}
