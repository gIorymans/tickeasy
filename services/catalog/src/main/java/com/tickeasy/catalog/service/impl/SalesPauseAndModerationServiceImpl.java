package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.EventContentRemovedPayload;
import com.tickeasy.catalog.event.payload.EventSalesPausedPayload;
import com.tickeasy.catalog.event.payload.EventSalesResumedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.ContentRemovalRequest;
import com.tickeasy.catalog.model.dto.event.ContentRemovalResponse;
import com.tickeasy.catalog.model.dto.event.SalesPauseRequest;
import com.tickeasy.catalog.model.dto.event.SalesPauseStateResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.SalesPauseAndModerationService;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.redis.service.RedisService;
import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implementation of emergency sales pause, resume, and content moderation workflows. */
@Service
@RequiredArgsConstructor
@Slf4j
public class SalesPauseAndModerationServiceImpl implements SalesPauseAndModerationService {

  private static final String EVENT_SALES_PAUSED_TYPE = "EVENT_SALES_PAUSED";
  private static final String EVENT_SALES_RESUMED_TYPE = "EVENT_SALES_RESUMED";
  private static final String EVENT_CONTENT_REMOVED_TYPE = "EVENT_CONTENT_REMOVED";
  private static final String SALES_PAUSED_KEY_PREFIX = "event:";
  private static final String SALES_PAUSED_KEY_SUFFIX = ":sales_paused";
  private static final String SALES_PAUSED_REDIS_VALUE = "true";
  private static final Set<String> ALLOWED_CONTENT_REMOVAL_TARGETS =
      Set.of("bannerUrl", "description", "rules", "faqs");

  private final EventAccessLoader eventAccessLoader;
  private final MongoTemplate mongoTemplate;
  private final MongoOutboxWriter mongoOutboxWriter;
  private final RedisService redisService;
  private final PublicEventCache publicEventCache;
  private final AfterCommitExecutor afterCommitExecutor;
  private final ApplicationEventPublisher eventPublisher;

  @Override
  @Transactional
  public SalesPauseStateResponse pauseByOrganization(
      UUID organizationId,
      UUID actorId,
      UserRole actorRole,
      UUID eventId,
      SalesPauseRequest request) {
    String reason = validateReason(request != null ? request.getReason() : null);
    // Event managers may pause the events assigned to them, not only the organization manager.
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);

    validatePausableStatus(event);
    if (event.isSalePaused()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);
    }

    UserRole effectiveRole = actorRole != null ? actorRole : UserRole.ORG_MANAGER;
    return applyPause(event, actorId, effectiveRole, reason);
  }

  @Override
  @Transactional
  public SalesPauseStateResponse resumeByOrganization(
      UUID organizationId, UUID actorId, UserRole actorRole, UUID eventId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);

    if (!event.isSalePaused()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CANNOT_RESUME_SALE);
    }

    if (event.getPausedByRole() == UserRole.PLATFORM_ADMIN) {
      throw new EventException(ErrorCode.CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN);
    }

    UserRole effectiveRole = actorRole != null ? actorRole : UserRole.ORG_MANAGER;
    return applyResume(event, actorId, effectiveRole);
  }

  @Override
  @Transactional
  public SalesPauseStateResponse pauseByAdmin(
      UUID adminId, UUID eventId, SalesPauseRequest request) {
    String reason = validateReason(request != null ? request.getReason() : null);
    Event event = requireActiveEvent(eventId);

    validatePausableStatus(event);
    if (event.isSalePaused() && event.getPausedByRole() == UserRole.PLATFORM_ADMIN) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);
    }

    return applyPause(event, adminId, UserRole.PLATFORM_ADMIN, reason);
  }

  @Override
  @Transactional
  public SalesPauseStateResponse resumeByAdmin(UUID adminId, UUID eventId) {
    Event event = requireActiveEvent(eventId);

    if (!event.isSalePaused()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CANNOT_RESUME_SALE);
    }

    return applyResume(event, adminId, UserRole.PLATFORM_ADMIN);
  }

  @Override
  @Transactional
  public ContentRemovalResponse removeContent(
      UUID adminId, UUID eventId, ContentRemovalRequest request) {
    if (request == null
        || request.getTargetFields() == null
        || request.getTargetFields().isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_MODERATION_INVALID_TARGET);
    }

    for (String field : request.getTargetFields()) {
      if (field == null || !ALLOWED_CONTENT_REMOVAL_TARGETS.contains(field)) {
        throw new EventException(ErrorCode.CATALOG_MODERATION_INVALID_TARGET);
      }
    }

    String reason = validateReason(request.getReason());
    Event event = requireActiveEvent(eventId);

    Instant now = Instant.now();
    List<String> removedFields = List.copyOf(request.getTargetFields());
    Update update = new Update().set("updatedAt", now).inc("revision", 1L);

    if (removedFields.contains("bannerUrl")) {
      update.unset("bannerUrl");
    }
    if (removedFields.contains("description")) {
      update.unset("description");
    }
    if (removedFields.contains("rules")) {
      update.unset("rules");
    }
    if (removedFields.contains("faqs")) {
      update.set("faqs", List.of());
    }

    update.set(
        "contentRemoval",
        Event.ContentRemovalInfo.builder()
            .removedBy(adminId)
            .removedAt(now)
            .reason(reason)
            .removedFields(removedFields)
            .build());

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision()));

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    mongoOutboxWriter.enqueue(
        eventId,
        EVENT_CONTENT_REMOVED_TYPE,
        new EventContentRemovedPayload(
            updated.getId(),
            updated.getOrgId(),
            eventName(updated),
            recipients(updated),
            removedFields,
            reason,
            adminId,
            now));

    afterCommitExecutor.executeAfterCommit(
        () -> {
          publicEventCache.evictDetail(updated.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(updated.getId()));
        });

    return new ContentRemovalResponse(
        updated.getId().toString(), removedFields, reason, adminId, now, updated.getRevision());
  }

  private SalesPauseStateResponse applyPause(
      Event event, UUID actorId, UserRole actorRole, String reason) {
    Instant now = Instant.now();
    UUID eventId = event.getId();

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision()));

    Update update =
        new Update()
            .set("isSalePaused", true)
            .set("pausedBy", actorId)
            .set("pausedByRole", actorRole)
            .set("pauseReason", reason)
            .set("pausedAt", now)
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    EventSalesPausedPayload payload =
        new EventSalesPausedPayload(
            updated.getId(), updated.getOrgId(), actorId, actorRole, reason, now);
    mongoOutboxWriter.enqueue(eventId, EVENT_SALES_PAUSED_TYPE, payload);

    afterCommitExecutor.executeAfterCommit(
        () -> {
          redisService.set(salesPausedKey(eventId), SALES_PAUSED_REDIS_VALUE);
          publicEventCache.evictDetail(updated.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(updated.getId()));
        });

    return toSalesPauseStateResponse(updated);
  }

  private SalesPauseStateResponse applyResume(Event event, UUID actorId, UserRole actorRole) {
    Instant now = Instant.now();
    UUID eventId = event.getId();

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("isSalePaused")
                .is(true));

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
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    EventSalesResumedPayload payload =
        new EventSalesResumedPayload(updated.getId(), updated.getOrgId(), actorId, actorRole, now);
    mongoOutboxWriter.enqueue(eventId, EVENT_SALES_RESUMED_TYPE, payload);

    afterCommitExecutor.executeAfterCommit(
        () -> {
          redisService.delete(salesPausedKey(eventId));
          publicEventCache.evictDetail(updated.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(updated.getId()));
        });

    return toSalesPauseStateResponse(updated);
  }

  /** The creator and the submitter: the people who answer for the event content. */
  private static List<UUID> recipients(Event event) {
    Set<UUID> ids = new LinkedHashSet<>();
    if (event.getCreatedBy() != null) {
      ids.add(event.getCreatedBy());
    }
    if (event.getApproval() != null && event.getApproval().getSubmittedBy() != null) {
      ids.add(event.getApproval().getSubmittedBy());
    }
    return List.copyOf(ids);
  }

  private static String eventName(Event event) {
    if (event.getName() == null) {
      return null;
    }
    String vi = event.getName().getVi();
    return vi != null && !vi.isBlank() ? vi : event.getName().getEn();
  }

  private Event requireActiveEvent(UUID eventId) {
    Event event =
        mongoTemplate.findOne(
            Query.query(Criteria.where("_id").is(eventId).and("deletedAt").is(null)), Event.class);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }
    return event;
  }

  private void validatePausableStatus(Event event) {
    if (event.getStatus() != EventStatus.APPROVED && event.getStatus() != EventStatus.PUBLISHED) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CANNOT_PAUSE_SALE);
    }
  }

  private String validateReason(String rawReason) {
    if (rawReason == null || rawReason.trim().isEmpty() || rawReason.trim().length() > 1000) {
      throw new EventException(ErrorCode.CATALOG_MODERATION_REASON_REQUIRED);
    }
    return rawReason.trim();
  }

  private String salesPausedKey(UUID eventId) {
    return SALES_PAUSED_KEY_PREFIX + eventId + SALES_PAUSED_KEY_SUFFIX;
  }

  private SalesPauseStateResponse toSalesPauseStateResponse(Event event) {
    return new SalesPauseStateResponse(
        event.getId().toString(),
        event.getStatus(),
        event.isSalePaused(),
        event.getPausedBy(),
        event.getPausedByRole(),
        event.getPauseReason(),
        event.getPausedAt(),
        event.getRevision());
  }
}
