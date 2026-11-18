package com.tickeasy.catalog.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.controller.AdminEventChangeRequestController;
import com.tickeasy.catalog.controller.AdminEventModerationController;
import com.tickeasy.catalog.controller.AdminEventSubmissionController;
import com.tickeasy.catalog.controller.AdminFeeAndParameterController;
import com.tickeasy.catalog.controller.CategoryController;
import com.tickeasy.catalog.controller.EventChangeRequestController;
import com.tickeasy.catalog.controller.EventController;
import com.tickeasy.catalog.controller.EventSalesPauseController;
import com.tickeasy.catalog.controller.EventSubmissionController;
import com.tickeasy.catalog.controller.PublicEventController;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.FeeRateOverride;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.model.mapper.EventSessionMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.PublicEventMapper;
import com.tickeasy.catalog.model.mapper.RefundPolicyMapper;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.outbox.CatalogOutboxRecord;
import com.tickeasy.catalog.outbox.CatalogOutboxRelay;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.search.CatalogSearchProperties;
import com.tickeasy.catalog.search.EventSearchClient;
import com.tickeasy.catalog.search.EventSearchDocument;
import com.tickeasy.catalog.search.EventSearchSynchronizer;
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import com.tickeasy.catalog.service.impl.AdminEventSubmissionServiceImpl;
import com.tickeasy.catalog.service.impl.AdminFeeAndParameterServiceImpl;
import com.tickeasy.catalog.service.impl.EventChangeRequestServiceImpl;
import com.tickeasy.catalog.service.impl.EventMutationServiceImpl;
import com.tickeasy.catalog.service.impl.EventServiceImpl;
import com.tickeasy.catalog.service.impl.EventSubmissionServiceImpl;
import com.tickeasy.catalog.service.impl.FeeResolutionServiceImpl;
import com.tickeasy.catalog.service.impl.PublicEventServiceImpl;
import com.tickeasy.catalog.service.impl.SalesPauseAndModerationServiceImpl;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.SlugGenerator;
import com.tickeasy.common.aspect.RequireRoleAspect;
import com.tickeasy.common.config.WebMvcConfig;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.exception.GlobalExceptionHandler;
import com.tickeasy.common.interceptor.HeaderAuthInterceptor;
import com.tickeasy.common.redis.config.BlockingRedisConfig;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.apache.kafka.clients.producer.ProducerRecord;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.aop.AopAutoConfiguration;
import org.springframework.boot.autoconfigure.data.elasticsearch.ElasticsearchDataAutoConfiguration;
import org.springframework.boot.autoconfigure.data.mongo.MongoDataAutoConfiguration;
import org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration;
import org.springframework.boot.autoconfigure.elasticsearch.ElasticsearchClientAutoConfiguration;
import org.springframework.boot.autoconfigure.elasticsearch.ElasticsearchRestClientAutoConfiguration;
import org.springframework.boot.autoconfigure.http.HttpMessageConvertersAutoConfiguration;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.mongo.MongoAutoConfiguration;
import org.springframework.boot.autoconfigure.validation.ValidationAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.EnableAspectJAutoProxy;
import org.springframework.context.annotation.Import;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.MongoTransactionManager;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * Catalog approval lifecycle integration tests: event submission validation and concurrent admin
 * claim; approval, permanent fee locking, outbox relay and search synchronization; change request
 * application and cache eviction; and sales pause/resume with admin precedence.
 */
@SpringBootTest(
    classes = CatalogApprovalLifecycleIT.TestConfig.class,
    properties = {
      "spring.config.name=catalog-approval-lifecycle-test",
      "spring.data.mongodb.uuid-representation=standard"
    })
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class CatalogApprovalLifecycleIT {

  @Container static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7");

  @Container
  static final GenericContainer<?> ELASTIC =
      new GenericContainer<>(
              DockerImageName.parse("docker.elastic.co/elasticsearch/elasticsearch:8.11.1"))
          .withEnv("discovery.type", "single-node")
          .withEnv("xpack.security.enabled", "false")
          .withEnv("ingest.geoip.downloader.enabled", "false")
          .withEnv("ES_JAVA_OPTS", "-Xms512m -Xmx512m")
          .withExposedPorts(9200)
          .waitingFor(
              Wait.forHttp("/").forStatusCode(200).withStartupTimeout(Duration.ofMinutes(3)));

  @Container
  static final GenericContainer<?> REDIS =
      new GenericContainer<>(DockerImageName.parse("redis:7-alpine")).withExposedPorts(6379);

  private static final UUID ORG = UUID.fromString("0195f8b0-0000-7000-8000-000000000010");
  private static final UUID ACTOR = UUID.fromString("0195f8b0-0000-7000-8000-000000000001");
  private static final Instant SESSION = Instant.parse("2035-06-15T12:00:00Z");

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("spring.data.mongodb.uri", MONGO::getReplicaSetUrl);
    registry.add(
        "spring.elasticsearch.uris",
        () -> "http://" + ELASTIC.getHost() + ":" + ELASTIC.getMappedPort(9200));
    registry.add("spring.data.redis.host", REDIS::getHost);
    registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
  }

  @Autowired private MockMvc http;
  @Autowired private ObjectMapper json;
  @Autowired private MongoTemplate mongo;
  @Autowired private ElasticsearchOperations elasticsearch;
  @Autowired private RedisTemplate<String, Object> redis;
  @Autowired private PublicEventCache cache;
  @Autowired private EventSearchSynchronizer synchronizer;
  @Autowired private EventServiceImpl creates;
  @Autowired private EventMutationServiceImpl mutations;
  @Autowired private CatalogOutboxRelay outboxRelay;

  @MockitoSpyBean private EventRepository events;
  @MockitoBean private KafkaTemplate<String, String> kafkaTemplate;
  @MockitoBean private OrganizationEventAccessAdapter identity;

  private Category music;

  @BeforeEach
  void resetOwnContainers() {
    mongo.dropCollection(Event.class);
    mongo.dropCollection(EventSession.class);
    mongo.dropCollection(Category.class);
    mongo.dropCollection(PlatformConfig.class);
    mongo.dropCollection(FeeRateOverride.class);
    mongo.dropCollection(EventChangeRequest.class);
    mongo.dropCollection(CatalogOutboxRecord.class);
    mongo.dropCollection(SeatMap.class);
    mongo.dropCollection(Seat.class);

    var index = elasticsearch.indexOps(EventSearchDocument.class);
    if (index.exists()) {
      index.delete();
    }

    try (var connection = redis.getConnectionFactory().getConnection()) {
      connection.serverCommands().flushDb();
    }

    music =
        mongo.insert(
            Category.builder()
                .id(new ObjectId())
                .slug("music")
                .isActive(true)
                .name(new Category.LocalizedString("Music", "Music"))
                .build());

    mongo.insert(
        PlatformConfig.builder()
            .key("FINANCE_DEFAULTS")
            .defaultFeeRateBp(500)
            .gatewayPaymentFeeRateBp(200)
            .gatewayRefundFeeRateBp(0)
            .build());

    clearInvocations(events, kafkaTemplate, identity);

    when(identity.resolve(any(UUID.class), any(UUID.class)))
        .thenReturn(
            new OrganizationEventAccessAdapter.Access(UserRole.ORG_MANAGER, Set.<UUID>of()));
  }

  /**
   * IT-1: submit sự kiện: từ chối khi thiếu bannerUrl/sessions/ticketClasses (409), thành công khi
   * đủ; 2 Admin cùng claim đồng thời chỉ đúng 1 người thắng (200), người còn lại nhận 409
   * CATALOG_SUBMISSION_ALREADY_CLAIMED.
   */
  @Test
  void i01SubmitValidationAndConcurrentAdminClaim() throws Exception {
    Event draft = createDraftEvent("Incomplete Event");

    // 1. Submit missing bannerUrl / sessions / ticketClasses -> 409 Conflict
    http.perform(
            post("/api/v1/organizations/current/events/{eventId}/submissions", draft.getId())
                .header("X-User-Id", ACTOR)
                .header("X-User-Role", "ORG_MANAGER")
                .header("X-Organization-Id", ORG))
        .andExpect(status().isConflict());

    // 2. Complete bannerUrl, sessions, and ticketClasses
    completeEventForSubmission(draft);

    // Submit again -> 200 OK
    http.perform(
            post("/api/v1/organizations/current/events/{eventId}/submissions", draft.getId())
                .header("X-User-Id", ACTOR)
                .header("X-User-Role", "ORG_MANAGER")
                .header("X-Organization-Id", ORG))
        .andExpect(status().isOk());

    Event submitted = mongo.findById(draft.getId(), Event.class);
    assertThat(submitted.getStatus()).isEqualTo(EventStatus.PENDING_APPROVAL);
    assertThat(submitted.getApproval()).isNotNull();
    assertThat(submitted.getApproval().getStatus()).isEqualTo(Event.ApprovalStatus.PENDING);

    // 3. Concurrent Admin Claim with 2 different admins
    UUID adminA = UUID.randomUUID();
    UUID adminB = UUID.randomUUID();
    CountDownLatch ready = new CountDownLatch(2);
    CountDownLatch start = new CountDownLatch(1);
    AtomicInteger okCount = new AtomicInteger();
    AtomicInteger conflictCount = new AtomicInteger();

    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var taskA =
          executor.submit(
              () -> {
                ready.countDown();
                start.await();
                int statusCode =
                    http.perform(
                            post("/api/v1/admin/event-submissions/{eventId}/claim", draft.getId())
                                .header("X-User-Id", adminA)
                                .header("X-User-Role", "PLATFORM_ADMIN"))
                        .andReturn()
                        .getResponse()
                        .getStatus();
                if (statusCode == 200) {
                  okCount.incrementAndGet();
                } else if (statusCode == 409) {
                  conflictCount.incrementAndGet();
                }
                return statusCode;
              });

      var taskB =
          executor.submit(
              () -> {
                ready.countDown();
                start.await();
                int statusCode =
                    http.perform(
                            post("/api/v1/admin/event-submissions/{eventId}/claim", draft.getId())
                                .header("X-User-Id", adminB)
                                .header("X-User-Role", "PLATFORM_ADMIN"))
                        .andReturn()
                        .getResponse()
                        .getStatus();
                if (statusCode == 200) {
                  okCount.incrementAndGet();
                } else if (statusCode == 409) {
                  conflictCount.incrementAndGet();
                }
                return statusCode;
              });

      assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
      start.countDown();
      taskA.get(10, TimeUnit.SECONDS);
      taskB.get(10, TimeUnit.SECONDS);
    }

    assertThat(okCount.get()).isEqualTo(1);
    assertThat(conflictCount.get()).isEqualTo(1);

    Event claimed = mongo.findById(draft.getId(), Event.class);
    assertThat(claimed.getApproval().getStatus()).isEqualTo(Event.ApprovalStatus.IN_REVIEW);
    assertThat(claimed.getApproval().getAssignedAdminId()).isIn(adminA, adminB);
  }

  /**
   * IT-2: approve sự kiện: kiểm tra status = APPROVED, khóa phí vĩnh viễn (feeLockedAt,
   * firstApprovedAt, feeRateBp, feeSource); CatalogOutboxRecord ghi trong cùng transaction;
   * CatalogOutboxRelay chuyển message lên Kafka event-lifecycle-events theo chuẩn EventEnvelope
   * (snake_case) kèm 3 headers; EventSearchSynchronizer đồng bộ lên Elasticsearch và tìm thấy.
   */
  @Test
  void i02ApproveLocksFeeWritesOutboxRelaysToKafkaAndSyncsToElasticsearch() throws Exception {
    Event event = createDraftEvent("Nebula Symphony");
    completeEventForSubmission(event);

    // Submit
    http.perform(
            post("/api/v1/organizations/current/events/{eventId}/submissions", event.getId())
                .header("X-User-Id", ACTOR)
                .header("X-User-Role", "ORG_MANAGER")
                .header("X-Organization-Id", ORG))
        .andExpect(status().isOk());

    UUID admin = UUID.randomUUID();
    // Claim
    http.perform(
            post("/api/v1/admin/event-submissions/{eventId}/claim", event.getId())
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN"))
        .andExpect(status().isOk());

    // Configure Organization FeeRateOverride = 350 bp
    mongo.insert(
        FeeRateOverride.builder()
            .id(new ObjectId())
            .scope(FeeRateOverride.Scope.ORGANIZATION)
            .targetId(ORG)
            .feeRateBp(350)
            .reason("Strategic partner preferential rate")
            .effectiveFrom(Instant.now().minusSeconds(86400))
            .effectiveTo(Instant.now().plusSeconds(86400 * 365))
            .createdAt(Instant.now())
            .updatedAt(Instant.now())
            .build());

    // Approve
    http.perform(
            post("/api/v1/admin/event-submissions/{eventId}/approve", event.getId())
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reviewNote\":\"Approved for public ticket sale\"}"))
        .andExpect(status().isOk());

    // 1. Verify Event state in MongoDB
    Event approved = mongo.findById(event.getId(), Event.class);
    assertThat(approved.getStatus()).isEqualTo(EventStatus.APPROVED);
    assertThat(approved.getFeeRateBp()).isEqualTo(350);
    assertThat(approved.getFeeSource()).isEqualTo(FeeSource.ORGANIZATION_OVERRIDE);
    assertThat(approved.getFirstApprovedAt()).isNotNull();
    assertThat(approved.getFeeLockedAt()).isNotNull();

    // 2. Verify Outbox record in catalog_outbox_messages
    Query outboxQuery =
        Query.query(
            Criteria.where("aggregateId")
                .is(event.getId().toString())
                .and("eventType")
                .is("EVENT_APPROVED"));
    CatalogOutboxRecord outboxRecord = mongo.findOne(outboxQuery, CatalogOutboxRecord.class);
    assertThat(outboxRecord).isNotNull();
    assertThat(outboxRecord.getTopic()).isEqualTo(KafkaTopics.EVENT_LIFECYCLE_TOPIC);
    assertThat(outboxRecord.getStatus()).isEqualTo(CatalogOutboxRecord.Status.PENDING);

    // 3. Relay to Kafka
    @SuppressWarnings("unchecked")
    SendResult<String, String> dummyResult = mock(SendResult.class);
    when(kafkaTemplate.send(any(ProducerRecord.class)))
        .thenReturn(CompletableFuture.completedFuture(dummyResult));

    outboxRelay.relayPendingMessages();

    @SuppressWarnings("unchecked")
    ArgumentCaptor<ProducerRecord<String, String>> recordCaptor =
        ArgumentCaptor.forClass(ProducerRecord.class);
    verify(kafkaTemplate).send(recordCaptor.capture());
    ProducerRecord<String, String> producerRecord = recordCaptor.getValue();

    assertThat(producerRecord.topic()).isEqualTo(KafkaTopics.EVENT_LIFECYCLE_TOPIC);
    assertThat(producerRecord.key()).isEqualTo(event.getId().toString());

    // Verify 3 Kafka headers
    assertThat(producerRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_ID)).isNotNull();
    assertThat(
            new String(
                producerRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_TYPE).value(),
                StandardCharsets.UTF_8))
        .isEqualTo("EVENT_APPROVED");
    assertThat(
            new String(
                producerRecord.headers().lastHeader(EventEnvelope.HEADER_EVENT_VERSION).value(),
                StandardCharsets.UTF_8))
        .isEqualTo("1");

    // Verify EventEnvelope snake_case payload
    JsonNode envelopeJson = json.readTree(producerRecord.value());
    assertThat(envelopeJson.path("event_id").asText())
        .isEqualTo(outboxRecord.getEventId().toString());
    assertThat(envelopeJson.path("event_type").asText()).isEqualTo("EVENT_APPROVED");
    assertThat(envelopeJson.path("event_version").asInt()).isEqualTo(1);
    assertThat(envelopeJson.has("payload")).isTrue();

    // Verify outbox status updated to PUBLISHED
    CatalogOutboxRecord publishedRecord =
        mongo.findById(outboxRecord.getId(), CatalogOutboxRecord.class);
    assertThat(publishedRecord.getStatus()).isEqualTo(CatalogOutboxRecord.Status.PUBLISHED);

    // 4. Synchronize to Elasticsearch and verify public query and detail
    synchronize();
    assertIds("?q=Nebula", List.of(event.getId().toString()));
    JsonNode detail = detail(approved);
    assertThat(detail.path("id").asText()).isEqualTo(event.getId().toString());
    assertThat(detail.path("name").path("vi").asText()).isEqualTo("Nebula Symphony");
  }

  /**
   * IT-3: Duyệt EventChangeRequest (approve): áp dụng diff vào Event, tăng revision, ghi Outbox
   * EVENT_CHANGE_APPROVED, xóa cache Redis PublicEventCache, và lần đọc GET /api/v1/events/{slug}
   * tiếp theo trả về dữ liệu mới.
   */
  @Test
  void i03ApproveChangeRequestAppliesDiffWritesOutboxAndEvictsPublicCache() throws Exception {
    Event approved = setupApprovedEvent("Nebula V1", 350);

    // Warm up Redis cache
    detail(approved);
    String cacheKey = cache.detailKey(approved.getSlug());
    assertThat(redis.hasKey(cacheKey)).isTrue();

    // BTC creates EventChangeRequest to rename event to "Nebula V2"
    String createCrJson =
        """
        {
          "name": {"vi": "Nebula V2", "en": "Nebula V2"},
          "reason": "Rebranding sponsor update"
        }
        """;

    String responseBody =
        http.perform(
                post(
                        "/api/v1/organizations/current/events/{eventId}/change-requests",
                        approved.getId())
                    .header("X-User-Id", ACTOR)
                    .header("X-User-Role", "ORG_MANAGER")
                    .header("X-Organization-Id", ORG)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(createCrJson))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

    String requestId = json.readTree(responseBody).path("data").path("id").asText();
    assertThat(requestId).isNotBlank();

    UUID admin = UUID.randomUUID();
    // Admin claim change request
    http.perform(
            post("/api/v1/admin/event-change-requests/{requestId}/claim", requestId)
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN"))
        .andExpect(status().isOk());

    // Admin approve change request
    http.perform(
            post("/api/v1/admin/event-change-requests/{requestId}/approve", requestId)
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reviewNote\":\"Approved name update\"}"))
        .andExpect(status().isOk());

    // 1. Verify Redis cache evicted
    assertThat(redis.hasKey(cacheKey)).isFalse();

    // 2. Verify Outbox record EVENT_CHANGE_APPROVED created
    CatalogOutboxRecord crOutbox =
        mongo.findOne(
            Query.query(
                Criteria.where("aggregateId")
                    .is(approved.getId().toString())
                    .and("eventType")
                    .is("EVENT_CHANGE_APPROVED")),
            CatalogOutboxRecord.class);
    assertThat(crOutbox).isNotNull();

    // 3. Verify event updated in MongoDB with revision bumped
    Event updatedEvent = mongo.findById(approved.getId(), Event.class);
    assertThat(updatedEvent.getName().getVi()).isEqualTo("Nebula V2");
    assertThat(updatedEvent.getRevision()).isGreaterThan(approved.getRevision());

    // 4. Next read returns fresh content with fee rate remaining locked at 350
    JsonNode freshDetail = detail(approved);
    assertThat(freshDetail.path("name").path("vi").asText()).isEqualTo("Nebula V2");
    assertThat(updatedEvent.getFeeRateBp()).isEqualTo(350);
  }

  /**
   * IT-4: sales-pause và DELETE sales-pause: bật/tắt cờ Redis event:{eventId}:sales_paused, chặn
   * BTC tự mở lại khi bị SYSTEM_ADMIN khóa (403 CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN), xóa cache
   * PublicEventCache.
   */
  @Test
  void i04SalesPauseAndResumeEnforceAdminPrecedenceUpdateRedisFlagAndEvictCache() throws Exception {
    Event approved = setupApprovedEvent("Festival 2026", 350);

    // Warm up Redis cache
    detail(approved);
    String cacheKey = cache.detailKey(approved.getSlug());
    assertThat(redis.hasKey(cacheKey)).isTrue();

    String flagKey = "event:" + approved.getId() + ":sales_paused";
    UUID admin = UUID.randomUUID();

    // 1. Admin forces sales pause
    http.perform(
            post("/api/v1/admin/events/{eventId}/sales-pause", approved.getId())
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"Content copyright dispute investigation\"}"))
        .andExpect(status().isOk());

    // Check Redis flag set to "true"
    assertThat(redis.hasKey(flagKey)).isTrue();
    // Check cache evicted
    assertThat(redis.hasKey(cacheKey)).isFalse();

    // Check Outbox record EVENT_SALES_PAUSED
    CatalogOutboxRecord pauseOutbox =
        mongo.findOne(
            Query.query(
                Criteria.where("aggregateId")
                    .is(approved.getId().toString())
                    .and("eventType")
                    .is("EVENT_SALES_PAUSED")),
            CatalogOutboxRecord.class);
    assertThat(pauseOutbox).isNotNull();

    // 2. BTC attempts to resume sales -> 403 Forbidden
    http.perform(
            delete("/api/v1/organizations/current/events/{eventId}/sales-pause", approved.getId())
                .header("X-User-Id", ACTOR)
                .header("X-User-Role", "ORG_MANAGER")
                .header("X-Organization-Id", ORG))
        .andExpect(status().isForbidden());

    // Redis flag remains "true"
    assertThat(redis.hasKey(flagKey)).isTrue();

    // 3. Admin lifts sales pause
    http.perform(
            delete("/api/v1/admin/events/{eventId}/sales-pause", approved.getId())
                .header("X-User-Id", admin)
                .header("X-User-Role", "PLATFORM_ADMIN"))
        .andExpect(status().isOk());

    // Redis flag is removed
    assertThat(redis.hasKey(flagKey)).isFalse();

    // Outbox record EVENT_SALES_RESUMED created
    CatalogOutboxRecord resumeOutbox =
        mongo.findOne(
            Query.query(
                Criteria.where("aggregateId")
                    .is(approved.getId().toString())
                    .and("eventType")
                    .is("EVENT_SALES_RESUMED")),
            CatalogOutboxRecord.class);
    assertThat(resumeOutbox).isNotNull();
  }

  // --- Helper Methods ---

  private Event createDraftEvent(String name) {
    try {
      CreateEventRequest request =
          json.readValue(
              """
              {"name":{"vi":"%s","en":"%s"},"categoryId":"%s","venue":%s}
              """
                  .formatted(name, name, music.getId().toHexString(), venue("HCM")),
              CreateEventRequest.class);
      var response = creates.create(ORG, ACTOR, request);
      return events.findById(UUID.fromString(response.id())).orElseThrow();
    } catch (Exception exception) {
      throw new IllegalStateException(exception);
    }
  }

  private void completeEventForSubmission(Event event) {
    Instant now = Instant.now();
    event.setBannerUrl("https://cdn.tickeasy.com/banner.jpg");
    event.setSaleStartAt(now.minusSeconds(3600));
    event.setSaleEndAt(now.plusSeconds(86400 * 30));
    event.setTicketClasses(
        List.of(
            Event.TicketClass.builder()
                .id(UUID.randomUUID().toString())
                .name(new Category.LocalizedString("Standard", "Standard"))
                .price(100_000L)
                .totalQuantity(500)
                .seatType(com.tickeasy.common.enums.SeatType.GA)
                .maxPerOrder(10)
                .saleStartAt(now.minusSeconds(3600))
                .saleEndAt(now.plusSeconds(86400 * 30))
                .build()));
    events.save(event);

    mongo.insert(
        EventSession.builder()
            .id(UUID.randomUUID().toString())
            .eventId(event.getId())
            .sessionNo(1)
            .startsAt(SESSION)
            .endsAt(SESSION.plusSeconds(7200))
            .status(EventSessionStatus.SCHEDULED)
            .build());
  }

  private Event setupApprovedEvent(String name, int feeRateBp) {
    Event event = createDraftEvent(name);
    completeEventForSubmission(event);
    event.setStatus(EventStatus.APPROVED);
    event.setFeeRateBp(feeRateBp);
    event.setFeeSource(FeeSource.ORGANIZATION_OVERRIDE);
    event.setFirstApprovedAt(Instant.now());
    event.setFeeLockedAt(Instant.now());
    return events.save(event);
  }

  private String venue(String city) {
    return """
        {"name":{"vi":"Hall","en":"Hall"},"city":{"code":"%s",
         "name":{"vi":"City","en":"City"}},"address":{"vi":"Street","en":"Street"},
         "location":{"type":"Point","coordinates":[106.7,10.8]},"maxCapacity":100}
        """
        .formatted(city);
  }

  private void synchronize() {
    synchronizer.synchronize();
    elasticsearch.indexOps(EventSearchDocument.class).refresh();
  }

  private JsonNode detail(Event event) throws Exception {
    String body =
        http.perform(get("/api/v1/events/{slug}", event.getSlug()))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    return json.readTree(body).path("data");
  }

  private void assertIds(String query, List<String> expected) throws Exception {
    String body =
        http.perform(get("/api/v1/events" + query))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    JsonNode data = json.readTree(body).path("data");
    assertThat(data.path("content").isArray()).as("API page content: %s", body).isTrue();
    List<String> ids = new ArrayList<>();
    data.path("content").forEach(item -> ids.add(item.path("id").asText()));
    assertThat(ids).containsExactlyInAnyOrderElementsOf(expected);
  }

  @Configuration(proxyBeanMethods = false)
  @EnableAspectJAutoProxy
  @ImportAutoConfiguration({
    MongoAutoConfiguration.class,
    MongoDataAutoConfiguration.class,
    ElasticsearchRestClientAutoConfiguration.class,
    ElasticsearchClientAutoConfiguration.class,
    ElasticsearchDataAutoConfiguration.class,
    RedisAutoConfiguration.class,
    JacksonAutoConfiguration.class,
    HttpMessageConvertersAutoConfiguration.class,
    WebMvcAutoConfiguration.class,
    ValidationAutoConfiguration.class,
    AopAutoConfiguration.class
  })
  @EnableMongoRepositories(
      basePackages = {"com.tickeasy.catalog.repository", "com.tickeasy.catalog.outbox"})
  @Import({
    BlockingRedisConfig.class,
    PublicEventCache.class,
    EventSearchSynchronizer.class,
    EventSearchClient.class,
    PublicEventMapper.class,
    PublicEventServiceImpl.class,
    PublicEventController.class,
    EventServiceImpl.class,
    EventMutationServiceImpl.class,
    EventSubmissionServiceImpl.class,
    AdminEventSubmissionServiceImpl.class,
    EventChangeRequestServiceImpl.class,
    SalesPauseAndModerationServiceImpl.class,
    AdminFeeAndParameterServiceImpl.class,
    FeeResolutionServiceImpl.class,
    EventController.class,
    EventSubmissionController.class,
    AdminEventSubmissionController.class,
    EventChangeRequestController.class,
    AdminEventChangeRequestController.class,
    EventSalesPauseController.class,
    AdminEventModerationController.class,
    AdminFeeAndParameterController.class,
    CategoryController.class,
    EventMapper.class,
    LocalizedTextMapper.class,
    SlugGenerator.class,
    EventAccessLoader.class,
    EventEditPolicy.class,
    GuardedEventWriter.class,
    AfterCommitExecutor.class,
    SalesPolicyMapper.class,
    RefundPolicyMapper.class,
    TicketTypeMapper.class,
    EventSessionMapper.class,
    MongoOutboxWriter.class,
    CatalogOutboxRelay.class,
    OrganizationAccessGuard.class,
    HeaderAuthInterceptor.class,
    WebMvcConfig.class,
    RequireRoleAspect.class,
    GlobalExceptionHandler.class
  })
  static class TestConfig {
    @Bean
    CatalogSearchProperties catalogSearchProperties() {
      CatalogSearchProperties properties = new CatalogSearchProperties();
      properties.setIndexName("catalog-approval-lifecycle-test");
      return properties;
    }

    @Bean
    ReadCacheProperties readCacheProperties() {
      return new ReadCacheProperties();
    }

    @Bean
    MeterRegistry meters() {
      return new SimpleMeterRegistry();
    }

    @Bean
    RedisService redisService(RedisTemplate<String, Object> template) {
      return new RedisService(template);
    }

    @Bean
    MongoTransactionManager catalogTransactionManager(MongoDatabaseFactory factory) {
      return new MongoTransactionManager(factory);
    }
  }
}
