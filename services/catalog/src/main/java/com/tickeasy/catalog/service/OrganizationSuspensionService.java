package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.EventSalesPausedPayload;
import com.tickeasy.catalog.event.payload.EventSalesResumedPayload;
import com.tickeasy.catalog.event.payload.OrganizationSalesAckPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.CatalogInboxRecord;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.OrganizationSalesSuspension;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.OrganizationSalesSuspensionRepository;
import com.tickeasy.catalog.search.EventSearchSynchronizer;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Catalog side of the organization suspension saga. A suspension pauses the sales of the events on
 * sale and stamps them with the suspension id; the matching reactivation resumes exactly those
 * events. Each step is acknowledged to Identity through the outbox, in the same transaction.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrganizationSuspensionService {

  public static final String EVENT_TYPE_SUSPENDED = "ORGANIZATION_SUSPENDED";
  public static final String EVENT_TYPE_REACTIVATED = "ORGANIZATION_REACTIVATED";

  private static final String CONSUMER_NAME = "catalog.organization-events";
  private static final String ACK_SALES_PAUSED = "ORGANIZATION_SALES_PAUSED";
  private static final String ACK_SALES_RESUMED = "ORGANIZATION_SALES_RESUMED";
  private static final String EVENT_SALES_PAUSED_TYPE = "EVENT_SALES_PAUSED";
  private static final String EVENT_SALES_RESUMED_TYPE = "EVENT_SALES_RESUMED";
  private static final String PAUSE_REASON = "Organization suspended by platform admin";
  private static final String SALES_PAUSED_KEY_PREFIX = "event:";
  private static final String SALES_PAUSED_KEY_SUFFIX = ":sales_paused";
  private static final List<EventStatus> ON_SALE_STATUSES =
      List.of(EventStatus.APPROVED, EventStatus.PUBLISHED);

  private final MongoTemplate mongoTemplate;
  private final OrganizationSalesSuspensionRepository suspensions;
  private final MongoOutboxWriter outboxWriter;
  private final RedisService redisService;
  private final PublicEventCache publicEventCache;
  private final AfterCommitExecutor afterCommitExecutor;
  private final ObjectProvider<EventSearchSynchronizer> searchSynchronizer;

  /** Rejects creating or submitting events while the organization is suspended. */
  public void requireNotSuspended(UUID organizationId) {
    if (suspensions.existsByOrganizationIdAndActiveTrue(organizationId)) {
      throw new EventException(ErrorCode.CATALOG_ORGANIZATION_SUSPENDED);
    }
  }

  /**
   * Applies one suspension or reactivation event exactly once. The inbox insert, event updates and
   * acknowledgement commit together; a replay fails on the duplicate inbox id and rolls back.
   *
   * @throws org.springframework.dao.DuplicateKeyException if the event was already processed
   */
  @Transactional
  public void apply(EventEnvelope envelope) {
    CatalogInboxRecord inbox =
        CatalogInboxRecord.builder()
            .id(CONSUMER_NAME + ":" + envelope.eventId())
            .eventType(envelope.eventType())
            .processedAt(Instant.now())
            .build();
    mongoTemplate.insert(inbox);

    JsonNode payload = envelope.payload();
    if (payload == null || payload.isNull()) {
      throw new IllegalArgumentException(envelope.eventType() + " has no payload");
    }
    UUID organizationId = requiredUuid(payload, "organizationId", envelope.eventType());
    UUID suspensionId = requiredUuid(payload, "suspensionId", envelope.eventType());
    String causationId = envelope.eventId().toString();

    if (EVENT_TYPE_SUSPENDED.equals(envelope.eventType())) {
      UUID actorId = optionalUuid(payload, "suspendedBy");
      Instant suspendedAt = optionalInstant(payload, "suspendedAt");
      pauseSales(organizationId, suspensionId, actorId, suspendedAt, causationId);
    } else {
      UUID actorId = optionalUuid(payload, "reactivatedBy");
      resumeSales(organizationId, suspensionId, actorId, causationId);
    }
  }

  private void pauseSales(
      UUID organizationId,
      UUID suspensionId,
      UUID actorId,
      Instant suspendedAt,
      String causationId) {
    Criteria onSale =
        Criteria.where("orgId")
            .is(organizationId)
            .and("deletedAt")
            .is(null)
            .and("status")
            .in(ON_SALE_STATUSES)
            .and("isSalePaused")
            .is(false);
    List<Event> candidates = mongoTemplate.find(Query.query(onSale), Event.class);

    Instant now = Instant.now();
    List<UUID> pausedIds = new ArrayList<>();
    for (Event candidate : candidates) {
      // Same criteria again: skip events that changed state since they were read.
      Query query = Query.query(onSale).addCriteria(Criteria.where("_id").is(candidate.getId()));
      Update update =
          new Update()
              .set("isSalePaused", true)
              .set("pausedBy", actorId)
              .set("pausedByRole", UserRole.PLATFORM_ADMIN)
              .set("pauseReason", PAUSE_REASON)
              .set("pausedAt", now)
              .set("pausedBySuspensionId", suspensionId)
              .set("updatedAt", now)
              .inc("revision", 1L);
      Event updated =
          mongoTemplate.findAndModify(
              query, update, FindAndModifyOptions.options().returnNew(true), Event.class);
      if (updated == null) {
        continue;
      }
      pausedIds.add(updated.getId());
      EventSalesPausedPayload eventPayload =
          new EventSalesPausedPayload(
              updated.getId(), organizationId, actorId, UserRole.PLATFORM_ADMIN, PAUSE_REASON, now);
      outboxWriter.enqueue(updated.getId(), EVENT_SALES_PAUSED_TYPE, eventPayload);
      afterCommitExecutor.executeAfterCommit(() -> refreshEventReads(updated, true));
    }

    OrganizationSalesSuspension suspension =
        OrganizationSalesSuspension.builder()
            .id(suspensionId)
            .organizationId(organizationId)
            .active(true)
            .pausedEventIds(pausedIds)
            .suspendedAt(suspendedAt != null ? suspendedAt : now)
            .build();
    suspensions.save(suspension);

    OrganizationSalesAckPayload ack =
        new OrganizationSalesAckPayload(organizationId, suspensionId, pausedIds.size());
    outboxWriter.enqueueOrganizationEvent(organizationId, ACK_SALES_PAUSED, ack, causationId);
    log.info(
        "Paused {} events of suspended organization {} (suspension {})",
        pausedIds.size(),
        organizationId,
        suspensionId);
  }

  private void resumeSales(
      UUID organizationId, UUID suspensionId, UUID actorId, String causationId) {
    Criteria pausedBySuspension =
        Criteria.where("pausedBySuspensionId")
            .is(suspensionId)
            .and("isSalePaused")
            .is(true)
            .and("deletedAt")
            .is(null);
    List<Event> paused = mongoTemplate.find(Query.query(pausedBySuspension), Event.class);

    Instant now = Instant.now();
    int resumed = 0;
    for (Event candidate : paused) {
      Query query =
          Query.query(pausedBySuspension).addCriteria(Criteria.where("_id").is(candidate.getId()));
      Update update =
          new Update()
              .set("isSalePaused", false)
              .unset("pausedBy")
              .unset("pausedByRole")
              .unset("pauseReason")
              .unset("pausedAt")
              .unset("pausedBySuspensionId")
              .set("updatedAt", now)
              .inc("revision", 1L);
      Event updated =
          mongoTemplate.findAndModify(
              query, update, FindAndModifyOptions.options().returnNew(true), Event.class);
      if (updated == null) {
        continue;
      }
      resumed++;
      EventSalesResumedPayload eventPayload =
          new EventSalesResumedPayload(
              updated.getId(), organizationId, actorId, UserRole.PLATFORM_ADMIN, now);
      outboxWriter.enqueue(updated.getId(), EVENT_SALES_RESUMED_TYPE, eventPayload);
      afterCommitExecutor.executeAfterCommit(() -> refreshEventReads(updated, false));
    }

    // Upsert so a reactivation never fails when the suspension was not recorded here.
    Query suspensionQuery = Query.query(Criteria.where("_id").is(suspensionId));
    Update lift =
        new Update()
            .set("active", false)
            .set("liftedAt", now)
            .setOnInsert("organizationId", organizationId);
    mongoTemplate.upsert(suspensionQuery, lift, OrganizationSalesSuspension.class);

    OrganizationSalesAckPayload ack =
        new OrganizationSalesAckPayload(organizationId, suspensionId, resumed);
    outboxWriter.enqueueOrganizationEvent(organizationId, ACK_SALES_RESUMED, ack, causationId);
    log.info(
        "Resumed {} events of reactivated organization {} (suspension {})",
        resumed,
        organizationId,
        suspensionId);
  }

  /** Mirrors the pause flag to Redis, the public read cache and Elasticsearch after commit. */
  private void refreshEventReads(Event event, boolean paused) {
    String key = SALES_PAUSED_KEY_PREFIX + event.getId() + SALES_PAUSED_KEY_SUFFIX;
    if (paused) {
      redisService.set(key, "true");
    } else {
      redisService.delete(key);
    }
    publicEventCache.evictDetail(event.getSlug());
    EventSearchSynchronizer synchronizer = searchSynchronizer.getIfAvailable();
    if (synchronizer != null) {
      synchronizer.synchronizeEvent(event);
    }
  }

  private UUID requiredUuid(JsonNode payload, String field, String eventType) {
    String value = payload.path(field).asText(null);
    if (value == null) {
      throw new IllegalArgumentException(eventType + " has no " + field);
    }
    return UUID.fromString(value);
  }

  private UUID optionalUuid(JsonNode payload, String field) {
    String value = payload.path(field).asText(null);
    return value == null ? null : UUID.fromString(value);
  }

  private Instant optionalInstant(JsonNode payload, String field) {
    String value = payload.path(field).asText(null);
    return value == null ? null : Instant.parse(value);
  }
}
