package com.tickeasy.common.outbox;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.config.OutboxProperties;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ThreadFactory;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.springframework.context.SmartLifecycle;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Polls pending outbox rows and publishes them to Kafka as {@link EventEnvelope} JSON.
 *
 * <p>Delivery is at-least-once: a crash between the Kafka ack and the status update re-sends the
 * same {@code event_id}, so consumers must deduplicate (see {@link InboxService}). Events of one
 * aggregate share a Kafka key and partition, but a retried event can still overtake a later one, so
 * consumers must not rely on strict ordering.
 */
@Slf4j
public class OutboxRelay implements SmartLifecycle {

  private final JdbcOutboxRepository repository;
  private final KafkaTemplate<String, String> kafkaTemplate;
  private final TransactionTemplate transactionTemplate;
  private final ObjectMapper objectMapper;
  private final OutboxProperties properties;
  private final Clock clock;

  private ScheduledExecutorService executor;
  private volatile boolean running;

  public OutboxRelay(
      JdbcOutboxRepository repository,
      KafkaTemplate<String, String> kafkaTemplate,
      TransactionTemplate transactionTemplate,
      ObjectMapper objectMapper,
      OutboxProperties properties,
      Clock clock) {
    this.repository = repository;
    this.kafkaTemplate = kafkaTemplate;
    this.transactionTemplate = transactionTemplate;
    this.objectMapper = objectMapper;
    this.properties = properties;
    this.clock = clock;
  }

  @Override
  public synchronized void start() {
    if (running) {
      return;
    }
    executor = Executors.newScheduledThreadPool(2, namedThreadFactory());
    running = true;

    long pollMillis = properties.getRelay().getPollInterval().toMillis();
    executor.scheduleWithFixedDelay(
        this::relayPending, pollMillis, pollMillis, TimeUnit.MILLISECONDS);

    OutboxProperties.Cleanup cleanup = properties.getCleanup();
    if (cleanup.isEnabled()) {
      long cleanupMillis = cleanup.getInterval().toMillis();
      executor.scheduleWithFixedDelay(
          this::deleteExpired, cleanupMillis, cleanupMillis, TimeUnit.MILLISECONDS);
    }
    log.info(
        "Outbox relay started for table [{}], poll interval {}",
        properties.getTableName(),
        properties.getRelay().getPollInterval());
  }

  @Override
  public synchronized void stop() {
    if (!running) {
      return;
    }
    running = false;
    executor.shutdown();
    try {
      long waitMillis = properties.getRelay().getSendTimeout().toMillis() + 5_000;
      if (!executor.awaitTermination(waitMillis, TimeUnit.MILLISECONDS)) {
        executor.shutdownNow();
      }
    } catch (InterruptedException e) {
      executor.shutdownNow();
      Thread.currentThread().interrupt();
    }
    log.info("Outbox relay stopped");
  }

  @Override
  public boolean isRunning() {
    return running;
  }

  /**
   * Publishes every due event, batch by batch, until the backlog is drained.
   *
   * <p>Exceptions are logged instead of propagated because an exception would cancel all future
   * runs of a {@link ScheduledExecutorService} task.
   */
  void relayPending() {
    try {
      int batchSize = properties.getRelay().getBatchSize();
      while (running && relayBatch() >= batchSize) {
        // Keep draining while full batches are returned.
      }
    } catch (Exception e) {
      log.error("Outbox relay run failed", e);
    }
  }

  /**
   * Locks one batch, sends it and records the outcome in the same transaction.
   *
   * @return number of events processed in the batch
   */
  int relayBatch() {
    Integer processed =
        transactionTemplate.execute(
            status -> {
              List<OutboxRecord> due =
                  repository.lockDue(clock.instant(), properties.getRelay().getBatchSize());
              if (due.isEmpty()) {
                return 0;
              }

              List<CompletableFuture<SendResult<String, String>>> futures =
                  new ArrayList<>(due.size());
              for (OutboxRecord record : due) {
                futures.add(send(record));
              }

              List<UUID> published = new ArrayList<>(due.size());
              long deadline = System.nanoTime() + properties.getRelay().getSendTimeout().toNanos();
              for (int i = 0; i < due.size(); i++) {
                OutboxRecord record = due.get(i);
                try {
                  long remaining = Math.max(0, deadline - System.nanoTime());
                  futures.get(i).get(remaining, TimeUnit.NANOSECONDS);
                  published.add(record.id());
                } catch (InterruptedException e) {
                  Thread.currentThread().interrupt();
                  // Roll back so unconfirmed events stay pending; resending is safe.
                  throw new OutboxException("Outbox relay interrupted", e);
                } catch (ExecutionException e) {
                  handleFailure(record, e.getCause() != null ? e.getCause() : e);
                } catch (TimeoutException e) {
                  handleFailure(record, e);
                }
              }
              repository.markPublished(published, clock.instant());
              return due.size();
            });
    return processed == null ? 0 : processed;
  }

  /** Deletes published events past the retention period in small batches. */
  void deleteExpired() {
    try {
      OutboxProperties.Cleanup cleanup = properties.getCleanup();
      Instant before = clock.instant().minus(cleanup.getRetention());
      int deleted;
      int total = 0;
      do {
        deleted = repository.deletePublishedBefore(before, cleanup.getBatchSize());
        total += deleted;
      } while (running && deleted >= cleanup.getBatchSize());
      if (total > 0) {
        log.info("Deleted {} published outbox events older than {}", total, before);
      }
    } catch (Exception e) {
      log.error("Outbox cleanup run failed", e);
    }
  }

  private CompletableFuture<SendResult<String, String>> send(OutboxRecord record) {
    try {
      ProducerRecord<String, String> producerRecord =
          new ProducerRecord<>(record.topic(), record.aggregateId(), toEnvelopeJson(record));
      addHeader(producerRecord, EventEnvelope.HEADER_EVENT_ID, record.id().toString());
      addHeader(producerRecord, EventEnvelope.HEADER_EVENT_TYPE, record.eventType());
      addHeader(
          producerRecord,
          EventEnvelope.HEADER_EVENT_VERSION,
          String.valueOf(record.eventVersion()));
      return kafkaTemplate.send(producerRecord);
    } catch (Exception e) {
      return CompletableFuture.failedFuture(e);
    }
  }

  private String toEnvelopeJson(OutboxRecord record) throws Exception {
    ObjectNode envelope = objectMapper.createObjectNode();
    envelope.put(EventEnvelope.FIELD_EVENT_ID, record.id().toString());
    envelope.put(EventEnvelope.FIELD_EVENT_TYPE, record.eventType());
    envelope.put(EventEnvelope.FIELD_EVENT_VERSION, record.eventVersion());
    envelope.put(EventEnvelope.FIELD_OCCURRED_AT, record.occurredAt().toString());
    envelope.put(EventEnvelope.FIELD_PRODUCER, record.producer());
    envelope.put(EventEnvelope.FIELD_CORRELATION_ID, record.correlationId());
    envelope.put(EventEnvelope.FIELD_CAUSATION_ID, record.causationId());
    envelope.set(EventEnvelope.FIELD_PAYLOAD, objectMapper.readTree(record.payload()));
    return objectMapper.writeValueAsString(envelope);
  }

  private void handleFailure(OutboxRecord record, Throwable error) {
    int attempts = record.attemptCount() + 1;
    String message = error.getClass().getSimpleName() + ": " + error.getMessage();
    if (attempts >= properties.getRelay().getMaxAttempts()) {
      repository.markFailed(record.id(), attempts, message);
      log.error(
          "Outbox event {} [{}] failed after {} attempts and will not be retried",
          record.id(),
          record.eventType(),
          attempts,
          error);
      return;
    }
    Duration backoff = backoff(attempts);
    repository.scheduleRetry(record.id(), attempts, clock.instant().plus(backoff), message);
    log.warn(
        "Outbox event {} [{}] failed on attempt {}, retrying in {}: {}",
        record.id(),
        record.eventType(),
        attempts,
        backoff,
        message);
  }

  private Duration backoff(int attempts) {
    OutboxProperties.Relay relay = properties.getRelay();
    Duration delay = relay.getInitialBackoff().multipliedBy(1L << Math.min(attempts - 1, 20));
    return delay.compareTo(relay.getMaxBackoff()) > 0 ? relay.getMaxBackoff() : delay;
  }

  private static void addHeader(ProducerRecord<String, String> record, String name, String value) {
    record.headers().add(name, value.getBytes(StandardCharsets.UTF_8));
  }

  private static ThreadFactory namedThreadFactory() {
    AtomicInteger counter = new AtomicInteger();
    return runnable -> {
      Thread thread = new Thread(runnable, "outbox-relay-" + counter.incrementAndGet());
      thread.setDaemon(true);
      return thread;
    };
  }
}
