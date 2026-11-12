package com.tickeasy.catalog.outbox;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.EventEnvelope;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class CatalogOutboxRelay {

  private static final int DEFAULT_BATCH_SIZE = 50;
  private static final int DEFAULT_MAX_ATTEMPTS = 10;
  private static final long DEFAULT_STUCK_THRESHOLD_SECONDS = 60L;
  private static final long KAFKA_SEND_TIMEOUT_SECONDS = 5L;
  private static final long MAX_BACKOFF_SECONDS = 300L;

  private final MongoTemplate mongoTemplate;
  private final KafkaTemplate<String, String> kafkaTemplate;
  private final ObjectMapper objectMapper;

  @Value("${tickeasy.outbox.batch-size:50}")
  private int batchSize = DEFAULT_BATCH_SIZE;

  @Value("${tickeasy.outbox.max-attempts:10}")
  private int maxAttempts = DEFAULT_MAX_ATTEMPTS;

  @Value("${tickeasy.outbox.stuck-threshold-seconds:60}")
  private long stuckThresholdSeconds = DEFAULT_STUCK_THRESHOLD_SECONDS;

  @Scheduled(fixedDelayString = "${tickeasy.outbox.poll-interval-ms:2000}")
  public void relayPendingMessages() {
    for (int i = 0; i < batchSize; i++) {
      CatalogOutboxRecord record = claimNextRecord();
      if (record == null) {
        break;
      }
      publishRecord(record);
    }
  }

  CatalogOutboxRecord claimNextRecord() {
    Instant now = Instant.now();
    Instant stuckBefore = now.minusSeconds(stuckThresholdSeconds);

    Criteria pendingCriteria =
        Criteria.where("status")
            .is(CatalogOutboxRecord.Status.PENDING)
            .and("nextAttemptAt")
            .lte(now);

    Criteria stuckCriteria =
        Criteria.where("status")
            .is(CatalogOutboxRecord.Status.PROCESSING)
            .and("claimedAt")
            .lt(stuckBefore);

    Query query =
        new Query(new Criteria().orOperator(pendingCriteria, stuckCriteria))
            .with(Sort.by(Sort.Direction.ASC, "occurredAt"));

    Update update =
        new Update().set("status", CatalogOutboxRecord.Status.PROCESSING).set("claimedAt", now);

    FindAndModifyOptions options = FindAndModifyOptions.options().returnNew(true);

    return mongoTemplate.findAndModify(query, update, options, CatalogOutboxRecord.class);
  }

  void publishRecord(CatalogOutboxRecord record) {
    try {
      JsonNode payloadTree = objectMapper.readTree(record.getPayload());
      EventEnvelope envelope =
          new EventEnvelope(
              record.getEventId(),
              record.getEventType(),
              record.getEventVersion(),
              record.getOccurredAt(),
              record.getProducer(),
              record.getCorrelationId(),
              record.getCausationId(),
              payloadTree);

      String rawJson = objectMapper.writeValueAsString(envelope);

      ProducerRecord<String, String> producerRecord =
          new ProducerRecord<>(record.getTopic(), record.getAggregateId(), rawJson);

      producerRecord
          .headers()
          .add(
              EventEnvelope.HEADER_EVENT_ID,
              record.getEventId().toString().getBytes(StandardCharsets.UTF_8));
      producerRecord
          .headers()
          .add(
              EventEnvelope.HEADER_EVENT_TYPE,
              record.getEventType().getBytes(StandardCharsets.UTF_8));
      producerRecord
          .headers()
          .add(
              EventEnvelope.HEADER_EVENT_VERSION,
              String.valueOf(record.getEventVersion()).getBytes(StandardCharsets.UTF_8));

      kafkaTemplate.send(producerRecord).get(KAFKA_SEND_TIMEOUT_SECONDS, TimeUnit.SECONDS);

      record.setStatus(CatalogOutboxRecord.Status.PUBLISHED);
      record.setPublishedAt(Instant.now());
      record.setLastError(null);
      mongoTemplate.save(record);

      log.debug(
          "Successfully published outbox record eventId={} topic={} aggregateId={}",
          record.getEventId(),
          record.getTopic(),
          record.getAggregateId());
    } catch (Exception exception) {
      log.warn(
          "Failed to publish outbox record eventId={} attempt={}: {}",
          record.getEventId(),
          record.getAttemptCount() + 1,
          exception.getMessage());
      handlePublishFailure(record, exception);
    }
  }

  private void handlePublishFailure(CatalogOutboxRecord record, Exception exception) {
    int attempts = record.getAttemptCount() + 1;
    record.setAttemptCount(attempts);
    record.setLastError(exception.getMessage());

    if (attempts >= maxAttempts) {
      record.setStatus(CatalogOutboxRecord.Status.FAILED);
      log.error(
          "Outbox record eventId={} reached max attempts ({}) and is marked as FAILED",
          record.getEventId(),
          maxAttempts);
    } else {
      record.setStatus(CatalogOutboxRecord.Status.PENDING);
      long backoffSeconds = Math.min(MAX_BACKOFF_SECONDS, (long) Math.pow(2, attempts));
      record.setNextAttemptAt(Instant.now().plusSeconds(backoffSeconds));
    }

    mongoTemplate.save(record);
  }
}
