package com.tickeasy.catalog.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.controller.PublicEventController;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.model.dto.event.CreateEventRequest;
import com.tickeasy.catalog.model.dto.event.PatchEventRequest;
import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.PublicEventMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.search.CatalogSearchProperties;
import com.tickeasy.catalog.search.EventSearchClient;
import com.tickeasy.catalog.search.EventSearchDocument;
import com.tickeasy.catalog.search.EventSearchSynchronizer;
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import com.tickeasy.catalog.service.impl.EventMutationServiceImpl;
import com.tickeasy.catalog.service.impl.EventServiceImpl;
import com.tickeasy.catalog.service.impl.PublicEventServiceImpl;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.SlugGenerator;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.config.BlockingRedisConfig;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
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
import org.springframework.context.annotation.Import;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.data.mongodb.repository.config.EnableMongoRepositories;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.elasticsearch.ElasticsearchContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/** Real storage and HTTP binding, isolated from the shared dev stack and sprint 2 approval. */
@SpringBootTest(
    classes = SprintOneCatalogIT.TestConfig.class,
    properties = {
      "spring.config.name=catalog-sprint1-test",
      "spring.data.mongodb.uuid-representation=standard"
    })
@AutoConfigureMockMvc
@Testcontainers
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class SprintOneCatalogIT {
  @Container static final MongoDBContainer MONGO = new MongoDBContainer("mongo:7.0");

  @Container
  static final ElasticsearchContainer ELASTIC =
      new ElasticsearchContainer("docker.elastic.co/elasticsearch/elasticsearch:8.17.4")
          .withEnv("xpack.security.enabled", "false")
          .withEnv("ES_JAVA_OPTS", "-Xms512m -Xmx512m");

  @Container
  static final GenericContainer<?> REDIS =
      new GenericContainer<>(DockerImageName.parse("redis:7.4-alpine")).withExposedPorts(6379);

  private static final UUID ORG = UUID.randomUUID();
  private static final UUID ACTOR = UUID.randomUUID();
  private static final Instant SESSION = Instant.parse("2035-06-15T12:00:00Z");

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("spring.data.mongodb.uri", MONGO::getReplicaSetUrl);
    registry.add("spring.elasticsearch.uris", ELASTIC::getHttpHostAddress);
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
  @Autowired private GuardedEventWriter writer;
  @MockitoSpyBean private EventRepository events;
  @MockitoBean private OrganizationAccessGuard guard;
  @MockitoBean private OrganizationEventAccessAdapter identity;
  private Category music;
  private Category sport;

  @BeforeEach
  void resetOwnContainers() {
    mongo.dropCollection(Event.class);
    mongo.dropCollection(EventSession.class);
    mongo.dropCollection(Category.class);
    var index = elasticsearch.indexOps(EventSearchDocument.class);
    if (index.exists()) index.delete();
    // This Redis instance belongs exclusively to this test class.
    try (var connection = redis.getConnectionFactory().getConnection()) {
      connection.serverCommands().flushDb();
    }
    music = category("music");
    sport = category("sport");
    clearInvocations(events);
  }

  @Test
  void i01NewDraftIsStoredButNeverPubliclySearchable() throws Exception {
    Event draft = create("Nebula", "HCM", music);
    assertThat(mongo.findById(draft.getId(), Event.class).getStatus()).isEqualTo(EventStatus.DRAFT);
    synchronize();
    assertIds("?q=Nebula", List.of());
  }

  @Test
  void i02AndI03DraftEditsFlowFromMongoIntoAllSearchFilters() throws Exception {
    Event target = create("Oldtitle", "HN", sport);
    var patch =
        json.readValue(
            """
        {"name":{"vi":"Nebula","en":"Nebula"},"categoryId":"%s", "venue":%s}
        """
                .formatted(music.getId().toHexString(), venue("HCM")),
            PatchEventRequest.class);
    mutations.patch(ORG, ACTOR, target.getId(), patch);
    target = events.findById(target.getId()).orElseThrow();
    assertThat(target.getName().getVi()).isEqualTo("Nebula");
    publishFixture(target, SESSION);
    Event otherCity = create("Nebula", "HN", sport);
    publishFixture(otherCity, SESSION.plusSeconds(86400));
    publishFixture(create("Unrelated", "DN", sport), SESSION.plusSeconds(172800));
    create("Nebula", "HCM", music);
    Event deleted = create("Nebula", "HCM", music);
    publishFixture(deleted, SESSION);
    mongo.updateFirst(
        Query.query(Criteria.where("_id").is(deleted.getId())),
        Update.update("deletedAt", Instant.now()),
        Event.class);
    synchronize();
    List<String> expected = List.of(target.getId().toString());
    assertIds("?q=Nebula", List.of(target.getId().toString(), otherCity.getId().toString()));
    assertIds("?q=Nebula&city=HCM", expected);
    assertIds("?category=music", expected);
    assertIds("?city=HCM", expected);
    assertIds("?startsFrom=2035-06-15T00:00:00Z&startsTo=2035-06-15T23:59:59Z", expected);
    assertIds(
        "?q=Nebula&city=HCM&category=music&startsFrom=2035-06-15T00:00:00Z"
            + "&startsTo=2035-06-15T23:59:59Z",
        expected);
    assertIds("?q=Oldtitle", List.of());
    assertIds("?q=Nebula&city=HN&category=music", List.of());
  }

  @Test
  void i04DateRangeIncludesBothEndpointsButExcludesOutsideSessions() throws Exception {
    Event lower = create("Lower", "HCM", music);
    Event upper = create("Upper", "HCM", music);
    publishFixture(lower, SESSION);
    publishFixture(upper, SESSION.plusSeconds(60));
    publishFixture(create("Before", "HCM", music), SESSION.minusSeconds(1));
    publishFixture(create("After", "HCM", music), SESSION.plusSeconds(61));
    synchronize();
    assertIds(
        "?startsFrom=2035-06-15T12:00:00Z&startsTo=2035-06-15T12:01:00Z",
        List.of(lower.getId().toString(), upper.getId().toString()));
  }

  @Test
  void i05PublishedDescriptionEditRemainsSearchableAfterSynchronization() throws Exception {
    Event event = create("Nebula", "HCM", music);
    publishFixture(event, SESSION);
    synchronize();
    editDescription(event, "Updated");
    synchronize();
    Event stored = mongo.findById(event.getId(), Event.class);
    assertThat(
            elasticsearch.get(event.getId().toString(), EventSearchDocument.class).getUpdatedAt())
        .isEqualTo(stored.getUpdatedAt());
    assertThat(mongo.findById(event.getId(), Event.class).getDescription().getVi())
        .isEqualTo("Updated");
    assertIds("?q=Nebula&city=HCM&category=music", List.of(event.getId().toString()));
    assertThat(detail(event).path("description").path("vi").asText()).isEqualTo("Updated");
  }

  @Test
  void i06SecondReadUsesRealRedis() throws Exception {
    Event event = create("Nebula", "HCM", music);
    publishFixture(event, SESSION);
    clearInvocations(events);
    JsonNode first = detail(event);
    String key = cache.detailKey(event.getSlug());
    assertThat(redis.hasKey(key)).isTrue();
    assertThat(redis.getExpire(key, TimeUnit.SECONDS)).isPositive();
    assertThat(redis.opsForValue().get(key)).isInstanceOf(PublicEventDetailResponse.class);
    assertThat(detail(event)).isEqualTo(first);
    verify(events).findBySlugAndStatusInAndDeletedAtIsNull(anyString(), anySet());
  }

  @Test
  void i07MutationEvictsRealRedisAndNextReadReturnsFreshContent() throws Exception {
    Event event = create("Nebula", "HCM", music);
    publishFixture(event, SESSION);
    clearInvocations(events);
    detail(event);
    String key = cache.detailKey(event.getSlug());
    assertThat(redis.hasKey(key)).isTrue();
    editDescription(event, "Fresh");
    assertThat(redis.hasKey(key)).isFalse();
    assertThat(detail(event).path("description").path("vi").asText()).isEqualTo("Fresh");
    verify(events, times(2)).findBySlugAndStatusInAndDeletedAtIsNull(anyString(), anySet());
  }

  @Test
  void i08StaleWriteCannotOverwriteCommittedContent() {
    Event event = create("Nebula", "HCM", music);
    Event first = events.findById(event.getId()).orElseThrow();
    Event stale = events.findById(event.getId()).orElseThrow();
    first.setDescription(new Category.LocalizedString("First", "First"));
    writer.updateContent(first);
    stale.setDescription(new Category.LocalizedString("Stale", "Stale"));
    assertThatThrownBy(() -> writer.updateContent(stale))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE));
    assertThat(mongo.findById(event.getId(), Event.class).getDescription().getVi())
        .isEqualTo("First");
  }

  @Test
  void i09ConcurrentColdReadsShareOneMongoLoad() throws Exception {
    Event event = create("Nebula", "HCM", music);
    publishFixture(event, SESSION);
    clearInvocations(events);
    CountDownLatch start = new CountDownLatch(1);
    try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
      var first =
          executor.submit(
              () -> {
                start.await();
                return detail(event);
              });
      var second =
          executor.submit(
              () -> {
                start.await();
                return detail(event);
              });
      start.countDown();
      assertThat(first.get(15, TimeUnit.SECONDS)).isEqualTo(second.get(15, TimeUnit.SECONDS));
    }
    verify(events).findBySlugAndStatusInAndDeletedAtIsNull(anyString(), anySet());
  }

  private Category category(String slug) {
    return mongo.insert(
        Category.builder()
            .id(new ObjectId())
            .slug(slug)
            .isActive(true)
            .name(new Category.LocalizedString(slug, slug))
            .build());
  }

  private Event create(String name, String city, Category category) {
    try {
      CreateEventRequest request =
          json.readValue(
              """
          {"name":{"vi":"%s","en":"%s"},"categoryId":"%s","venue":%s}
          """
                  .formatted(name, name, category.getId().toHexString(), venue(city)),
              CreateEventRequest.class);
      var response = creates.create(ORG, ACTOR, request);
      return events.findById(UUID.fromString(response.id())).orElseThrow();
    } catch (java.io.IOException exception) {
      throw new IllegalStateException(exception);
    }
  }

  private String venue(String city) {
    return """
        {"name":{"vi":"Hall","en":"Hall"},"city":{"code":"%s",
         "name":{"vi":"City","en":"City"}},"address":{"vi":"Street","en":"Street"},
         "location":{"type":"Point","coordinates":[106.7,10.8]},"maxCapacity":100}
        """
        .formatted(city);
  }

  private void publishFixture(Event event, Instant startsAt) {
    // Approval is sprint 2; only lifecycle setup is bypassed, never indexing or caching.
    mongo.updateFirst(
        Query.query(Criteria.where("_id").is(event.getId())),
        Update.update("status", EventStatus.PUBLISHED),
        Event.class);
    mongo.insert(
        EventSession.builder()
            .id(java.util.UUID.randomUUID().toString())
            .eventId(event.getId())
            .sessionNo(1)
            .startsAt(startsAt)
            .endsAt(startsAt.plusSeconds(3600))
            .status(EventSessionStatus.SCHEDULED)
            .build());
  }

  private void synchronize() {
    synchronizer.synchronize();
    elasticsearch.indexOps(EventSearchDocument.class).refresh();
  }

  private void editDescription(Event event, String text) throws Exception {
    var patch =
        json.readValue(
            "{\"description\":{\"vi\":\"%s\",\"en\":\"%s\"}}".formatted(text, text),
            PatchEventRequest.class);
    mutations.patch(ORG, ACTOR, event.getId(), patch);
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
    ValidationAutoConfiguration.class
  })
  @EnableMongoRepositories(basePackageClasses = EventRepository.class)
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
    EventMapper.class,
    LocalizedTextMapper.class,
    SlugGenerator.class,
    EventAccessLoader.class,
    EventEditPolicy.class,
    GuardedEventWriter.class
  })
  static class TestConfig {
    @Bean
    CatalogSearchProperties catalogSearchProperties() {
      CatalogSearchProperties properties = new CatalogSearchProperties();
      properties.setIndexName("s1-catalog-test");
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
  }
}
