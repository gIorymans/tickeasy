package com.tickeasy.catalog.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Category.LocalizedString;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;

class EventSearchSynchronizerTest {

  private MongoTemplate mongo;
  private ElasticsearchOperations elasticsearch;
  private CatalogSearchProperties properties;
  private EventSearchSynchronizer synchronizer;

  @BeforeEach
  void setUp() {
    mongo = mock(MongoTemplate.class);
    elasticsearch = mock(ElasticsearchOperations.class);
    properties = new CatalogSearchProperties();
    synchronizer = new EventSearchSynchronizer(mongo, elasticsearch, properties);
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): upserts document when event is PUBLISHED")
  void upsertsPublishedEvent() {
    UUID eventId = UUID.randomUUID();
    ObjectId categoryId = new ObjectId();
    Instant futureStart = Instant.now().plusSeconds(3600);

    Event event =
        Event.builder()
            .id(eventId)
            .slug("rock-fest")
            .status(EventStatus.PUBLISHED)
            .categoryId(categoryId)
            .name(new LocalizedString("Lễ hội Rock", "Rock Fest"))
            .minPrice(100_000L)
            .maxPrice(500_000L)
            .isFeatured(true)
            .isSalePaused(false)
            .updatedAt(Instant.now())
            .build();

    Category category = new Category();
    category.setId(categoryId);
    category.setSlug("music");
    category.setName(new LocalizedString("Âm nhạc", "Music"));

    EventSession session = EventSession.builder().eventId(eventId).startsAt(futureStart).build();

    when(mongo.findById(eventId, Event.class)).thenReturn(event);
    when(mongo.find(any(Query.class), eq(EventSession.class))).thenReturn(List.of(session));
    when(mongo.findById(categoryId, Category.class)).thenReturn(category);

    synchronizer.synchronizeEvent(eventId);

    ArgumentCaptor<EventSearchDocument> captor = ArgumentCaptor.forClass(EventSearchDocument.class);
    verify(elasticsearch).save(captor.capture());
    verify(elasticsearch, never()).delete(any(String.class), eq(EventSearchDocument.class));

    EventSearchDocument doc = captor.getValue();
    assertThat(doc.getId()).isEqualTo(eventId.toString());
    assertThat(doc.getSlug()).isEqualTo("rock-fest");
    assertThat(doc.getNameVi()).isEqualTo("Lễ hội Rock");
    assertThat(doc.getCategorySlug()).isEqualTo("music");
    assertThat(doc.isFeatured()).isTrue();
    assertThat(doc.getNextSessionStartsAt()).isEqualTo(futureStart);
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): upserts document when event is APPROVED")
  void upsertsApprovedEvent() {
    UUID eventId = UUID.randomUUID();
    Event event =
        Event.builder()
            .id(eventId)
            .slug("tech-conf")
            .status(EventStatus.APPROVED)
            .name(new LocalizedString("Hội thảo Tech", null))
            .build();

    when(mongo.findById(eventId, Event.class)).thenReturn(event);
    when(mongo.find(any(Query.class), eq(EventSession.class))).thenReturn(List.of());

    synchronizer.synchronizeEvent(eventId);

    verify(elasticsearch).save(any(EventSearchDocument.class));
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): deletes document when event is missing in MongoDB")
  void deletesWhenEventMissing() {
    UUID eventId = UUID.randomUUID();
    when(mongo.findById(eventId, Event.class)).thenReturn(null);

    synchronizer.synchronizeEvent(eventId);

    verify(elasticsearch).delete(eventId.toString(), EventSearchDocument.class);
    verify(elasticsearch, never()).save(any(EventSearchDocument.class));
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): deletes document when event is soft-deleted")
  void deletesWhenEventDeleted() {
    UUID eventId = UUID.randomUUID();
    Event event =
        Event.builder().id(eventId).status(EventStatus.PUBLISHED).deletedAt(Instant.now()).build();
    when(mongo.findById(eventId, Event.class)).thenReturn(event);

    synchronizer.synchronizeEvent(eventId);

    verify(elasticsearch).delete(eventId.toString(), EventSearchDocument.class);
    verify(elasticsearch, never()).save(any(EventSearchDocument.class));
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): deletes document when event is DRAFT or CANCELLED")
  void deletesWhenEventNotSearchableStatus() {
    for (EventStatus nonSearchable : List.of(EventStatus.DRAFT, EventStatus.CANCELLED)) {
      UUID eventId = UUID.randomUUID();
      Event event = Event.builder().id(eventId).status(nonSearchable).build();
      when(mongo.findById(eventId, Event.class)).thenReturn(event);

      synchronizer.synchronizeEvent(eventId);

      verify(elasticsearch).delete(eventId.toString(), EventSearchDocument.class);
    }
    verify(elasticsearch, never()).save(any(EventSearchDocument.class));
  }

  @Test
  @DisplayName("synchronizeEvent(UUID): swallows Elasticsearch errors without throwing")
  void failsSafeOnElasticsearchError() {
    UUID eventId = UUID.randomUUID();
    Event event =
        Event.builder()
            .id(eventId)
            .slug("fail-safe")
            .status(EventStatus.PUBLISHED)
            .name(new LocalizedString("Test", "Test"))
            .build();

    when(mongo.findById(eventId, Event.class)).thenReturn(event);
    when(mongo.find(any(Query.class), eq(EventSession.class))).thenReturn(List.of());
    doThrow(new RuntimeException("ES unavailable"))
        .when(elasticsearch)
        .save(any(EventSearchDocument.class));

    assertThatCode(() -> synchronizer.synchronizeEvent(eventId)).doesNotThrowAnyException();
  }
}
