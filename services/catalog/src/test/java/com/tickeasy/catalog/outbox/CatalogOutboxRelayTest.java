package com.tickeasy.catalog.outbox;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.catalog.event.payload.EventSalesPausedPayload;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.support.PersistenceExceptionTranslator;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.UpdateDefinition;
import org.springframework.kafka.core.DefaultKafkaProducerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;

class CatalogOutboxRelayTest {

  private FakeMongoTemplate mongoTemplate;
  private FakeKafkaTemplate kafkaTemplate;
  private ObjectMapper objectMapper;
  private CatalogOutboxRelay relay;
  private CatalogOutboxRepository outboxRepository;
  private MongoOutboxWriter writer;
  private AtomicReference<CatalogOutboxRecord> savedOutboxRef;

  static class FakeKafkaTemplate extends KafkaTemplate<String, String> {
    ProducerRecord<String, String> lastRecord;
    boolean shouldFail;
    String failureMessage = "Kafka connection refused";

    FakeKafkaTemplate() {
      super(new DefaultKafkaProducerFactory<>(Map.of()));
    }

    @Override
    public CompletableFuture<SendResult<String, String>> send(
        ProducerRecord<String, String> record) {
      this.lastRecord = record;
      if (shouldFail) {
        CompletableFuture<SendResult<String, String>> future = new CompletableFuture<>();
        future.completeExceptionally(new RuntimeException(failureMessage));
        return future;
      }
      return CompletableFuture.completedFuture(null);
    }
  }

  static class FakeMongoTemplate extends MongoTemplate {
    CatalogOutboxRecord recordToReturnOnClaim;
    CatalogOutboxRecord lastSavedRecord;

    FakeMongoTemplate() {
      super(createDummyFactory());
    }

    private static MongoDatabaseFactory createDummyFactory() {
      return (MongoDatabaseFactory)
          Proxy.newProxyInstance(
              MongoDatabaseFactory.class.getClassLoader(),
              new Class<?>[] {MongoDatabaseFactory.class},
              (proxy, method, args) -> {
                if ("getExceptionTranslator".equals(method.getName())) {
                  return (PersistenceExceptionTranslator) ex -> null;
                }
                return null;
              });
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T findAndModify(
        Query query, UpdateDefinition update, FindAndModifyOptions options, Class<T> entityClass) {
      T record = (T) recordToReturnOnClaim;
      recordToReturnOnClaim = null;
      return record;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T save(T objectToSave) {
      if (objectToSave instanceof CatalogOutboxRecord record) {
        this.lastSavedRecord = record;
      }
      return objectToSave;
    }
  }

  @BeforeEach
  void setUp() {
    mongoTemplate = new FakeMongoTemplate();
    kafkaTemplate = new FakeKafkaTemplate();
    objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
    savedOutboxRef = new AtomicReference<>();

    outboxRepository =
        (CatalogOutboxRepository)
            Proxy.newProxyInstance(
                CatalogOutboxRepository.class.getClassLoader(),
                new Class<?>[] {CatalogOutboxRepository.class},
                (proxy, method, args) -> {
                  if ("save".equals(method.getName()) && args != null && args.length == 1) {
                    CatalogOutboxRecord rec = (CatalogOutboxRecord) args[0];
                    savedOutboxRef.set(rec);
                    return rec;
                  }
                  return null;
                });

    relay = new CatalogOutboxRelay(mongoTemplate, kafkaTemplate, objectMapper);
    writer = new MongoOutboxWriter(outboxRepository, objectMapper);
  }

  @Test
  @DisplayName("enqueueAndRelayPublishesStandardEventEnvelopeWithHeaders")
  void enqueueAndRelayPublishesStandardEventEnvelopeWithHeaders() throws Exception {
    UUID eventId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID actorId = UUID.randomUUID();
    Instant now = Instant.now();

    EventSalesPausedPayload payload =
        new EventSalesPausedPayload(
            eventId, orgId, actorId, UserRole.PLATFORM_ADMIN, "Verification needed", now);

    writer.enqueue(eventId, "EVENT_SALES_PAUSED", payload);

    CatalogOutboxRecord enqueued = savedOutboxRef.get();
    assertThat(enqueued).isNotNull();
    assertThat(enqueued.getEventId()).isNotNull();
    assertThat(enqueued.getTopic()).isEqualTo(KafkaTopics.EVENT_LIFECYCLE_TOPIC);
    assertThat(enqueued.getEventType()).isEqualTo("EVENT_SALES_PAUSED");
    assertThat(enqueued.getAggregateId()).isEqualTo(eventId.toString());
    assertThat(enqueued.getStatus()).isEqualTo(CatalogOutboxRecord.Status.PENDING);
    assertThat(enqueued.getAttemptCount()).isZero();

    mongoTemplate.recordToReturnOnClaim = enqueued;
    relay.relayPendingMessages();

    ProducerRecord<String, String> capturedRecord = kafkaTemplate.lastRecord;
    assertThat(capturedRecord).isNotNull();
    assertThat(capturedRecord.topic()).isEqualTo(KafkaTopics.EVENT_LIFECYCLE_TOPIC);
    assertThat(capturedRecord.key()).isEqualTo(eventId.toString());

    assertThat(capturedRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_ID).value())
        .isEqualTo(enqueued.getEventId().toString().getBytes(StandardCharsets.UTF_8));
    assertThat(capturedRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_TYPE).value())
        .isEqualTo("EVENT_SALES_PAUSED".getBytes(StandardCharsets.UTF_8));
    assertThat(capturedRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_VERSION).value())
        .isEqualTo("1".getBytes(StandardCharsets.UTF_8));

    JsonNode body = objectMapper.readTree(capturedRecord.value());
    assertThat(body.get("event_id").asText()).isEqualTo(enqueued.getEventId().toString());
    assertThat(body.get("event_type").asText()).isEqualTo("EVENT_SALES_PAUSED");
    assertThat(body.get("event_version").asInt()).isEqualTo(1);
    assertThat(body.get("producer").asText()).isEqualTo("catalog-service");
    assertThat(body.get("payload").get("eventId").asText()).isEqualTo(eventId.toString());
    assertThat(body.get("payload").get("reason").asText()).isEqualTo("Verification needed");

    CatalogOutboxRecord publishedRecord = mongoTemplate.lastSavedRecord;
    assertThat(publishedRecord).isNotNull();
    assertThat(publishedRecord.getStatus()).isEqualTo(CatalogOutboxRecord.Status.PUBLISHED);
    assertThat(publishedRecord.getPublishedAt()).isNotNull();
    assertThat(publishedRecord.getLastError()).isNull();
  }

  @Test
  @DisplayName("relayFailureIncrementsAttemptAndSchedulesBackoffThenMarksFailedAtMaxAttempts")
  void relayFailureIncrementsAttemptAndSchedulesBackoffThenMarksFailedAtMaxAttempts() {
    UUID eventId = UUID.randomUUID();
    CatalogOutboxRecord initialRecord =
        CatalogOutboxRecord.builder()
            .eventId(UUID.randomUUID())
            .aggregateId(eventId.toString())
            .topic(KafkaTopics.EVENT_LIFECYCLE_TOPIC)
            .eventType("EVENT_SALES_PAUSED")
            .eventVersion(1)
            .producer("catalog-service")
            .payload("{\"eventId\":\"" + eventId + "\"}")
            .status(CatalogOutboxRecord.Status.PROCESSING)
            .attemptCount(0)
            .occurredAt(Instant.now())
            .build();

    kafkaTemplate.shouldFail = true;
    kafkaTemplate.failureMessage = "Kafka connection refused";

    relay.publishRecord(initialRecord);

    CatalogOutboxRecord updated = mongoTemplate.lastSavedRecord;
    assertThat(updated).isNotNull();
    assertThat(updated.getAttemptCount()).isEqualTo(1);
    assertThat(updated.getStatus()).isEqualTo(CatalogOutboxRecord.Status.PENDING);
    assertThat(updated.getNextAttemptAt()).isAfter(Instant.now().minusSeconds(1));
    assertThat(updated.getLastError()).contains("Kafka connection refused");

    CatalogOutboxRecord nineAttemptsRecord =
        CatalogOutboxRecord.builder()
            .eventId(UUID.randomUUID())
            .aggregateId(eventId.toString())
            .topic(KafkaTopics.EVENT_LIFECYCLE_TOPIC)
            .eventType("EVENT_SALES_PAUSED")
            .eventVersion(1)
            .producer("catalog-service")
            .payload("{\"eventId\":\"" + eventId + "\"}")
            .status(CatalogOutboxRecord.Status.PROCESSING)
            .attemptCount(9)
            .occurredAt(Instant.now())
            .build();

    relay.publishRecord(nineAttemptsRecord);

    CatalogOutboxRecord failedRecord = mongoTemplate.lastSavedRecord;
    assertThat(failedRecord).isNotNull();
    assertThat(failedRecord.getAttemptCount()).isEqualTo(10);
    assertThat(failedRecord.getStatus()).isEqualTo(CatalogOutboxRecord.Status.FAILED);
  }
}
