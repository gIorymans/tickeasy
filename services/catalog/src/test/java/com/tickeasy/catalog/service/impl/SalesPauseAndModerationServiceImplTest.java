package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.cache.ReadCacheProperties;
import com.tickeasy.catalog.event.payload.EventSalesPausedPayload;
import com.tickeasy.catalog.event.payload.EventSalesResumedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.ContentRemovalRequest;
import com.tickeasy.catalog.model.dto.event.ContentRemovalResponse;
import com.tickeasy.catalog.model.dto.event.SalesPauseRequest;
import com.tickeasy.catalog.model.dto.event.SalesPauseStateResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.support.PersistenceExceptionTranslator;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.UpdateDefinition;

public class SalesPauseAndModerationServiceImplTest {

  private static final UUID EVENT_ID = UUID.randomUUID();
  private static final UUID ORG_ID = UUID.randomUUID();
  private static final UUID MANAGER_ID = UUID.randomUUID();
  private static final UUID ADMIN_ID = UUID.randomUUID();
  private static final String SLUG = "summer-concert-2026";
  private static final String SALES_PAUSED_REDIS_KEY = "event:" + EVENT_ID + ":sales_paused";

  private FakeMongoTemplate mongoTemplate;
  private FakeMongoOutboxWriter fakeOutboxWriter;
  private FakeRedisService fakeRedisService;
  private FakePublicEventCache fakePublicCache;
  private EventAccessLoader fakeAccessLoader;
  private Event currentEvent;
  private SalesPauseAndModerationServiceImpl service;

  @BeforeEach
  void setUp() {
    mongoTemplate = new FakeMongoTemplate();
    fakeOutboxWriter = new FakeMongoOutboxWriter();
    fakeRedisService = new FakeRedisService();
    fakePublicCache = new FakePublicEventCache();
    AfterCommitExecutor afterCommitExecutor = new AfterCommitExecutor();

    fakeAccessLoader =
        new EventAccessLoader(null, null) {
          @Override
          public Event load(UUID organizationId, UUID actorId, UUID eventId, boolean write) {
            if (currentEvent == null
                || !currentEvent.getId().equals(eventId)
                || !currentEvent.getOrgId().equals(organizationId)) {
              throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
            }
            return currentEvent;
          }
        };

    service =
        new SalesPauseAndModerationServiceImpl(
            fakeAccessLoader,
            mongoTemplate,
            fakeOutboxWriter,
            fakeRedisService,
            fakePublicCache,
            afterCommitExecutor,
            event -> {});

    currentEvent = buildSampleEvent(EventStatus.APPROVED);
    mongoTemplate.currentEvent = currentEvent;
  }

  @Test
  @DisplayName(
      "organizationPauseSetsFlagWritesOutboxSetsRedisKeyAndEvictsCache: pauses APPROVED and PUBLISHED events")
  void organizationPauseSetsFlagWritesOutboxSetsRedisKeyAndEvictsCache() {
    SalesPauseRequest request =
        SalesPauseRequest.builder().reason("  Temporary technical check  ").build();

    SalesPauseStateResponse response =
        service.pauseByOrganization(ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID, request);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.status()).isEqualTo(EventStatus.APPROVED);
    assertThat(response.isSalePaused()).isTrue();
    assertThat(response.pausedBy()).isEqualTo(MANAGER_ID);
    assertThat(response.pausedByRole()).isEqualTo(UserRole.ORG_MANAGER);
    assertThat(response.pauseReason()).isEqualTo("Temporary technical check");
    assertThat(response.pausedAt()).isNotNull();
    assertThat(response.revision()).isEqualTo(2L);

    assertThat(fakeRedisService.store).containsEntry(SALES_PAUSED_REDIS_KEY, "true");
    assertThat(fakePublicCache.evictedSlugs).containsExactly(SLUG);

    assertThat(fakeOutboxWriter.messages).hasSize(1);
    FakeMongoOutboxWriter.EnqueuedMessage outboxMsg = fakeOutboxWriter.messages.getFirst();
    assertThat(outboxMsg.aggregateEventId()).isEqualTo(EVENT_ID);
    assertThat(outboxMsg.eventType()).isEqualTo("EVENT_SALES_PAUSED");
    assertThat(outboxMsg.payload()).isInstanceOf(EventSalesPausedPayload.class);

    EventSalesPausedPayload payload = (EventSalesPausedPayload) outboxMsg.payload();
    assertThat(payload.eventId()).isEqualTo(EVENT_ID);
    assertThat(payload.orgId()).isEqualTo(ORG_ID);
    assertThat(payload.pausedBy()).isEqualTo(MANAGER_ID);
    assertThat(payload.pausedByRole()).isEqualTo(UserRole.ORG_MANAGER);
    assertThat(payload.reason()).isEqualTo("Temporary technical check");
    assertThat(payload.pausedAt()).isNotNull();

    // Also verify PUBLISHED status can be paused by EVENT_MANAGER
    currentEvent = buildSampleEvent(EventStatus.PUBLISHED);
    mongoTemplate.currentEvent = currentEvent;
    fakeOutboxWriter.messages.clear();
    fakePublicCache.evictedSlugs.clear();

    SalesPauseStateResponse publishedResponse =
        service.pauseByOrganization(ORG_ID, MANAGER_ID, UserRole.EVENT_MANAGER, EVENT_ID, request);
    assertThat(publishedResponse.isSalePaused()).isTrue();
    assertThat(publishedResponse.pausedByRole()).isEqualTo(UserRole.EVENT_MANAGER);
  }

  @Test
  @DisplayName(
      "organizationCannotResumeEventPausedBySystemAdmin: throws 403 CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN")
  void organizationCannotResumeEventPausedBySystemAdmin() {
    currentEvent.setSalePaused(true);
    currentEvent.setPausedBy(ADMIN_ID);
    currentEvent.setPausedByRole(UserRole.PLATFORM_ADMIN);
    currentEvent.setPauseReason("Suspected policy violation");
    currentEvent.setPausedAt(Instant.now());
    fakeRedisService.set(SALES_PAUSED_REDIS_KEY, "true");

    assertThatThrownBy(
            () -> service.resumeByOrganization(ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN);

    assertThat(fakeRedisService.store).containsEntry(SALES_PAUSED_REDIS_KEY, "true");
    assertThat(fakeOutboxWriter.messages).isEmpty();
  }

  @Test
  @DisplayName(
      "systemAdminCanResumeEventPausedByAdminOrOrganizationAndDeletesRedisKey: admin can resume both admin-paused and org-paused events")
  void systemAdminCanResumeEventPausedByAdminOrOrganizationAndDeletesRedisKey() {
    // Case 1: Event paused by PLATFORM_ADMIN (upgraded from org pause)
    service.pauseByOrganization(
        ORG_ID,
        MANAGER_ID,
        UserRole.ORG_MANAGER,
        EVENT_ID,
        new SalesPauseRequest("Organizer pause"));
    assertThat(currentEvent.getPausedByRole()).isEqualTo(UserRole.ORG_MANAGER);

    // Admin overrides organizer pause -> upgrades pausedByRole to PLATFORM_ADMIN
    SalesPauseStateResponse adminPauseResponse =
        service.pauseByAdmin(ADMIN_ID, EVENT_ID, new SalesPauseRequest("Admin lock override"));
    assertThat(adminPauseResponse.isSalePaused()).isTrue();
    assertThat(adminPauseResponse.pausedBy()).isEqualTo(ADMIN_ID);
    assertThat(adminPauseResponse.pausedByRole()).isEqualTo(UserRole.PLATFORM_ADMIN);
    assertThat(adminPauseResponse.pauseReason()).isEqualTo("Admin lock override");
    assertThat(fakeRedisService.store).containsEntry(SALES_PAUSED_REDIS_KEY, "true");

    fakeOutboxWriter.messages.clear();
    fakePublicCache.evictedSlugs.clear();

    // Admin resumes sales
    SalesPauseStateResponse resumeResponse = service.resumeByAdmin(ADMIN_ID, EVENT_ID);

    assertThat(resumeResponse.isSalePaused()).isFalse();
    assertThat(resumeResponse.pausedBy()).isNull();
    assertThat(resumeResponse.pausedByRole()).isNull();
    assertThat(resumeResponse.pauseReason()).isNull();
    assertThat(resumeResponse.pausedAt()).isNull();

    assertThat(fakeRedisService.store).doesNotContainKey(SALES_PAUSED_REDIS_KEY);
    assertThat(fakePublicCache.evictedSlugs).containsExactly(SLUG);

    assertThat(fakeOutboxWriter.messages).hasSize(1);
    FakeMongoOutboxWriter.EnqueuedMessage outboxMsg = fakeOutboxWriter.messages.getFirst();
    assertThat(outboxMsg.aggregateEventId()).isEqualTo(EVENT_ID);
    assertThat(outboxMsg.eventType()).isEqualTo("EVENT_SALES_RESUMED");
    assertThat(outboxMsg.payload()).isInstanceOf(EventSalesResumedPayload.class);

    EventSalesResumedPayload payload = (EventSalesResumedPayload) outboxMsg.payload();
    assertThat(payload.eventId()).isEqualTo(EVENT_ID);
    assertThat(payload.orgId()).isEqualTo(ORG_ID);
    assertThat(payload.resumedBy()).isEqualTo(ADMIN_ID);
    assertThat(payload.resumedByRole()).isEqualTo(UserRole.PLATFORM_ADMIN);
    assertThat(payload.resumedAt()).isNotNull();

    // Case 2: Event paused by organization -> organization can resume it directly
    service.pauseByOrganization(
        ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID, new SalesPauseRequest("Maintenance"));
    assertThat(fakeRedisService.store).containsEntry(SALES_PAUSED_REDIS_KEY, "true");

    SalesPauseStateResponse orgResumeResponse =
        service.resumeByOrganization(ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID);
    assertThat(orgResumeResponse.isSalePaused()).isFalse();
    assertThat(fakeRedisService.store).doesNotContainKey(SALES_PAUSED_REDIS_KEY);
  }

  @Test
  @DisplayName(
      "pauseRejectsWhenEventIsDraftOrAlreadyPaused: rejects non-pausable statuses and duplicate pause")
  void pauseRejectsWhenEventIsDraftOrAlreadyPaused() {
    SalesPauseRequest request = new SalesPauseRequest("Pause reason");

    for (EventStatus nonPausableStatus :
        List.of(
            EventStatus.DRAFT,
            EventStatus.PENDING_APPROVAL,
            EventStatus.REJECTED,
            EventStatus.COMPLETED,
            EventStatus.CANCELLED)) {
      currentEvent.setStatus(nonPausableStatus);

      assertThatThrownBy(
              () ->
                  service.pauseByOrganization(
                      ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID, request))
          .isInstanceOf(EventException.class)
          .extracting(ex -> ((EventException) ex).getErrorCode())
          .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);

      assertThatThrownBy(() -> service.pauseByAdmin(ADMIN_ID, EVENT_ID, request))
          .isInstanceOf(EventException.class)
          .extracting(ex -> ((EventException) ex).getErrorCode())
          .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);
    }

    // Rejects when not paused on resume
    currentEvent.setStatus(EventStatus.APPROVED);
    currentEvent.setSalePaused(false);
    assertThatThrownBy(
            () -> service.resumeByOrganization(ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_RESUME_SALE);

    assertThatThrownBy(() -> service.resumeByAdmin(ADMIN_ID, EVENT_ID))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_RESUME_SALE);

    // Rejects duplicate pause by organization when already paused
    service.pauseByOrganization(ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID, request);
    assertThatThrownBy(
            () ->
                service.pauseByOrganization(
                    ORG_ID, MANAGER_ID, UserRole.ORG_MANAGER, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);

    // Rejects duplicate pause by admin when already paused by PLATFORM_ADMIN
    service.pauseByAdmin(ADMIN_ID, EVENT_ID, request);
    assertThatThrownBy(() -> service.pauseByAdmin(ADMIN_ID, EVENT_ID, request))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);
  }

  @Test
  @DisplayName(
      "contentRemovalClearsRequestedFieldsIncrementsRevisionAndEvictsCache: clears allowed fields and rejects invalid targets")
  void contentRemovalClearsRequestedFieldsIncrementsRevisionAndEvictsCache() {
    ContentRemovalRequest validRequest =
        ContentRemovalRequest.builder()
            .targetFields(List.of("bannerUrl", "description", "rules", "faqs"))
            .reason("  Copyright infringement in banner and description  ")
            .build();

    ContentRemovalResponse response = service.removeContent(ADMIN_ID, EVENT_ID, validRequest);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.removedFields())
        .containsExactly("bannerUrl", "description", "rules", "faqs");
    assertThat(response.reason()).isEqualTo("Copyright infringement in banner and description");
    assertThat(response.removedBy()).isEqualTo(ADMIN_ID);
    assertThat(response.removedAt()).isNotNull();
    assertThat(response.revision()).isEqualTo(2L);

    assertThat(currentEvent.getBannerUrl()).isNull();
    assertThat(currentEvent.getDescription()).isNull();
    assertThat(currentEvent.getRules()).isNull();
    assertThat(currentEvent.getFaqs()).isEmpty();
    assertThat(currentEvent.getContentRemoval()).isNotNull();
    assertThat(currentEvent.getContentRemoval().getRemovedBy()).isEqualTo(ADMIN_ID);
    assertThat(currentEvent.getContentRemoval().getReason())
        .isEqualTo("Copyright infringement in banner and description");
    assertThat(currentEvent.getContentRemoval().getRemovedFields())
        .containsExactly("bannerUrl", "description", "rules", "faqs");

    assertThat(fakePublicCache.evictedSlugs).containsExactly(SLUG);

    // Reject invalid target field (e.g. "name" or "venue")
    ContentRemovalRequest invalidFieldRequest =
        ContentRemovalRequest.builder()
            .targetFields(List.of("bannerUrl", "name"))
            .reason("Invalid field removal")
            .build();

    assertThatThrownBy(() -> service.removeContent(ADMIN_ID, EVENT_ID, invalidFieldRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_MODERATION_INVALID_TARGET);

    // Reject empty target list
    ContentRemovalRequest emptyTargetRequest =
        ContentRemovalRequest.builder().targetFields(List.of()).reason("Empty target list").build();

    assertThatThrownBy(() -> service.removeContent(ADMIN_ID, EVENT_ID, emptyTargetRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_MODERATION_INVALID_TARGET);

    // Reject blank reason
    ContentRemovalRequest blankReasonRequest =
        ContentRemovalRequest.builder().targetFields(List.of("bannerUrl")).reason("   ").build();

    assertThatThrownBy(() -> service.removeContent(ADMIN_ID, EVENT_ID, blankReasonRequest))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_MODERATION_REASON_REQUIRED);
  }

  private Event buildSampleEvent(EventStatus status) {
    return Event.builder()
        .id(EVENT_ID)
        .orgId(ORG_ID)
        .slug(SLUG)
        .name(new Category.LocalizedString("Summer Concert VI", "Summer Concert EN"))
        .description(new Category.LocalizedString("Description VI", "Description EN"))
        .bannerUrl("https://cdn.tickeasy.vn/banners/sample.png")
        .rules(new Category.LocalizedString("Rules VI", "Rules EN"))
        .faqs(
            List.of(
                Event.Faq.builder()
                    .question(new Category.LocalizedString("Question VI?", "Question EN?"))
                    .answer(new Category.LocalizedString("Answer VI.", "Answer EN."))
                    .build()))
        .status(status)
        .isSalePaused(false)
        .revision(1L)
        .build();
  }

  static class FakeMongoTemplate extends MongoTemplate {
    Event currentEvent;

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
    public <T> T findOne(Query query, Class<T> entityClass) {
      if (Event.class.equals(entityClass)) {
        return (T) currentEvent;
      }
      return null;
    }

    @Override
    @SuppressWarnings("unchecked")
    public <T> T findAndModify(
        Query query, UpdateDefinition update, FindAndModifyOptions options, Class<T> entityClass) {
      if (!Event.class.equals(entityClass) || currentEvent == null) {
        return null;
      }

      Document updateDoc = update.getUpdateObject();
      Document setDoc = updateDoc.get("$set", Document.class);
      if (setDoc != null) {
        if (setDoc.containsKey("isSalePaused")) {
          currentEvent.setSalePaused(setDoc.getBoolean("isSalePaused"));
        }
        if (setDoc.containsKey("pausedBy")) {
          currentEvent.setPausedBy((UUID) setDoc.get("pausedBy"));
        }
        if (setDoc.containsKey("pausedByRole")) {
          currentEvent.setPausedByRole((UserRole) setDoc.get("pausedByRole"));
        }
        if (setDoc.containsKey("pauseReason")) {
          currentEvent.setPauseReason(setDoc.getString("pauseReason"));
        }
        if (setDoc.containsKey("pausedAt")) {
          currentEvent.setPausedAt((Instant) setDoc.get("pausedAt"));
        }
        if (setDoc.containsKey("updatedAt")) {
          currentEvent.setUpdatedAt((Instant) setDoc.get("updatedAt"));
        }
        if (setDoc.containsKey("faqs")) {
          currentEvent.setFaqs((List<Event.Faq>) setDoc.get("faqs"));
        }
        if (setDoc.containsKey("contentRemoval")) {
          currentEvent.setContentRemoval((Event.ContentRemovalInfo) setDoc.get("contentRemoval"));
        }
      }

      Document unsetDoc = updateDoc.get("$unset", Document.class);
      if (unsetDoc != null) {
        if (unsetDoc.containsKey("pausedBy")) {
          currentEvent.setPausedBy(null);
        }
        if (unsetDoc.containsKey("pausedByRole")) {
          currentEvent.setPausedByRole(null);
        }
        if (unsetDoc.containsKey("pauseReason")) {
          currentEvent.setPauseReason(null);
        }
        if (unsetDoc.containsKey("pausedAt")) {
          currentEvent.setPausedAt(null);
        }
        if (unsetDoc.containsKey("bannerUrl")) {
          currentEvent.setBannerUrl(null);
        }
        if (unsetDoc.containsKey("description")) {
          currentEvent.setDescription(null);
        }
        if (unsetDoc.containsKey("rules")) {
          currentEvent.setRules(null);
        }
      }

      Document incDoc = updateDoc.get("$inc", Document.class);
      if (incDoc != null && incDoc.containsKey("revision")) {
        long delta = ((Number) incDoc.get("revision")).longValue();
        currentEvent.setRevision(currentEvent.getRevision() + delta);
      }

      return (T) currentEvent;
    }
  }

  static class FakeMongoOutboxWriter extends MongoOutboxWriter {
    List<EnqueuedMessage> messages = new ArrayList<>();

    record EnqueuedMessage(UUID aggregateEventId, String eventType, Object payload) {}

    FakeMongoOutboxWriter() {
      super(null, null);
    }

    @Override
    public void enqueue(UUID aggregateEventId, String eventType, Object payload) {
      messages.add(new EnqueuedMessage(aggregateEventId, eventType, payload));
    }
  }

  static class FakeRedisService extends RedisService {
    Map<String, Object> store = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public void set(String key, Object value) {
      store.put(key, value);
    }

    @Override
    public void delete(String key) {
      store.remove(key);
    }
  }

  static class FakePublicEventCache extends PublicEventCache {
    List<String> evictedSlugs = new ArrayList<>();

    FakePublicEventCache() {
      super(
          null,
          new ReadCacheProperties(),
          new SimpleMeterRegistry(),
          io.micrometer.observation.ObservationRegistry.NOOP);
    }

    @Override
    public void evictDetail(String slug) {
      evictedSlugs.add(slug);
    }
  }
}
