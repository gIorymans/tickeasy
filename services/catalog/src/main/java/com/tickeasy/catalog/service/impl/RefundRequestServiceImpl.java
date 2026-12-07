package com.tickeasy.catalog.service.impl;

import com.mongodb.MongoException;
import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.OrganizerRefundApprovedPayload;
import com.tickeasy.catalog.event.payload.OrganizerRefundRejectedPayload;
import com.tickeasy.catalog.event.payload.RefundRequestSubmittedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationDirectoryAdapter;
import com.tickeasy.catalog.grpc.SettlementHoldAdapter;
import com.tickeasy.catalog.model.dto.refund.AdminRefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.ApproveRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.CreateRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.RefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.RefundRequestResponse;
import com.tickeasy.catalog.model.dto.refund.RejectRefundRequestRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.catalog.model.entity.RefundRequestSessionClaim;
import com.tickeasy.catalog.model.mapper.RefundRequestMapper;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.RefundRequestRepository;
import com.tickeasy.catalog.repository.RefundRequestSessionClaimRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.RefundRequestService;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.RefundScopeResolver;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.OrganizerRefundReasonType;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
@Slf4j
public class RefundRequestServiceImpl implements RefundRequestService {

  static final String REFUND_REQUEST_SUBMITTED = "REFUND_REQUEST_SUBMITTED";
  static final String ORGANIZER_REFUND_APPROVED = "ORGANIZER_REFUND_APPROVED";
  static final String ORGANIZER_REFUND_REJECTED = "ORGANIZER_REFUND_REJECTED";

  private static final Set<EventStatus> REFUNDABLE_EVENT_STATUSES =
      Set.of(EventStatus.APPROVED, EventStatus.PUBLISHED, EventStatus.COMPLETED);
  private static final Set<EventStatus> CANCELLABLE_EVENT_STATUSES =
      Set.of(EventStatus.APPROVED, EventStatus.PUBLISHED);
  private static final String DEFAULT_CURRENCY = "VND";
  private static final int MONGO_DUPLICATE_KEY = 11000;
  private static final int MONGO_WRITE_CONFLICT = 112;

  private final EventAccessLoader eventAccessLoader;
  private final RefundScopeResolver scopeResolver;
  private final RefundRequestRepository refundRequests;
  private final RefundRequestSessionClaimRepository claims;
  private final EventRepository events;
  private final EventSessionRepository sessions;
  private final PlatformConfigRepository platformConfigs;
  private final SettlementHoldAdapter settlementHoldAdapter;
  private final OrganizationDirectoryAdapter organizationDirectory;
  private final MongoTemplate mongoTemplate;
  private final MongoOutboxWriter outboxWriter;
  private final PublicEventCache publicEventCache;
  private final AfterCommitExecutor afterCommitExecutor;
  private final ApplicationEventPublisher eventPublisher;

  @Override
  public PageResponse<RefundRequestResponse> listForOrganization(
      UUID organizationId, UUID actorId, UUID eventId, RefundRequestListQuery query) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, false);
    Pageable pageable =
        PageRequest.of(
            query.getPage(), query.getSize(), Sort.by(Sort.Direction.DESC, "submittedAt"));
    Page<RefundRequest> page =
        query.getStatus() == null
            ? refundRequests.findByEventIdAndOrgId(eventId, organizationId, pageable)
            : refundRequests.findByEventIdAndOrgIdAndStatus(
                eventId, organizationId, query.getStatus(), pageable);
    return toPage(page, Map.of(event.getId(), event));
  }

  @Override
  @Transactional
  public RefundRequestResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateRefundRequestRequest request) {
    Event event = eventAccessLoader.loadForManager(organizationId, actorId, eventId);
    if (!REFUNDABLE_EVENT_STATUSES.contains(event.getStatus())) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE);
    }
    validateReasonType(request.getScope(), request.getReasonType());
    List<EventSession> scopeSessions = resolveScope(eventId, request);
    List<String> sessionIds = scopeSessions.stream().map(EventSession::getId).toList();

    UUID refundRequestId = UUID.randomUUID();
    SettlementHoldAdapter.Eligibility eligibility =
        settlementHoldAdapter.checkRefundEligibility(organizationId, eventId);
    if (!eligibility.refundAllowed()) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT);
    }

    Instant now = Instant.now();
    claimSessions(refundRequestId, eventId, sessionIds, now);

    // Registered before the call: a timeout may still have created the hold.
    releaseHoldUnlessCommitted(refundRequestId);
    SettlementHoldAdapter.PlacedHold hold =
        settlementHoldAdapter.placeRefundHold(organizationId, eventId, refundRequestId);

    List<String> pausedSessionIds = pauseSales(scopeSessions, refundRequestId, now);
    RefundRequest saved =
        refundRequests.insert(
            RefundRequest.builder()
                .id(refundRequestId)
                .eventId(eventId)
                .orgId(organizationId)
                .scope(request.getScope())
                .sessionIds(sessionIds)
                .pausedSessionIds(pausedSessionIds)
                .reasonType(request.getReasonType())
                .reason(request.getReason().trim())
                .announcementText(request.getAnnouncementText().trim())
                .status(RefundRequest.Status.PENDING_APPROVAL)
                .settlementHold(
                    RefundRequest.SettlementHoldSnapshot.builder()
                        .settlementExists(hold.settlementExists())
                        .settlementId(hold.settlementId())
                        .settlementStatus(hold.settlementStatus())
                        .holdId(hold.holdId())
                        .approvalRevoked(hold.approvalRevoked())
                        .build())
                .submittedBy(actorId)
                .submittedAt(now)
                .createdAt(now)
                .updatedAt(now)
                .build());

    outboxWriter.enqueueRefundRequestEvent(
        refundRequestId,
        REFUND_REQUEST_SUBMITTED,
        new RefundRequestSubmittedPayload(
            refundRequestId,
            organizationId,
            eventId,
            saved.getScope(),
            sessionIds,
            pausedSessionIds,
            saved.getReasonType(),
            actorId,
            now,
            hold.settlementExists(),
            hold.settlementId(),
            hold.holdId(),
            hold.approvalRevoked()));
    afterCommitExecutor.executeAfterCommit(
        () -> {
          publicEventCache.evictDetail(event.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(event.getId()));
        });
    log.info(
        "Refund request {} submitted for event {} covering {} sessions, {} paused",
        refundRequestId,
        eventId,
        sessionIds.size(),
        pausedSessionIds.size());
    return RefundRequestMapper.toResponse(saved, event, byId(scopeSessions));
  }

  @Override
  public RefundRequestResponse getForOrganization(
      UUID organizationId, UUID actorId, UUID eventId, UUID refundRequestId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, false);
    RefundRequest request =
        refundRequests
            .findByIdAndEventIdAndOrgId(refundRequestId, eventId, organizationId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_REFUND_REQUEST_NOT_FOUND));
    return RefundRequestMapper.toResponse(request, event, loadSessions(request.getSessionIds()));
  }

  @Override
  public PageResponse<RefundRequestResponse> listForAdmin(AdminRefundRequestListQuery query) {
    RefundRequest.Status status =
        query.getStatus() == null ? RefundRequest.Status.PENDING_APPROVAL : query.getStatus();
    Criteria criteria = Criteria.where("status").is(status);
    if (query.getEventId() != null) {
      criteria.and("eventId").is(query.getEventId());
    }
    if (query.getOrgId() != null) {
      criteria.and("orgId").is(query.getOrgId());
    }
    Pageable pageable =
        PageRequest.of(
            query.getPage(), query.getSize(), Sort.by(Sort.Direction.ASC, "submittedAt"));
    List<RefundRequest> content =
        mongoTemplate.find(Query.query(criteria).with(pageable), RefundRequest.class);
    long total = mongoTemplate.count(Query.query(criteria), RefundRequest.class);
    Map<UUID, Event> eventsById =
        loadEvents(content.stream().map(RefundRequest::getEventId).collect(Collectors.toSet()));
    Map<String, EventSession> sessionsById =
        loadSessions(content.stream().flatMap(r -> r.getSessionIds().stream()).toList());
    Map<UUID, String> organizationNames =
        content.isEmpty()
            ? Map.of()
            : organizationDirectory.findDisplayNames(
                content.stream().map(RefundRequest::getOrgId).collect(Collectors.toSet()));
    List<RefundRequestResponse> items =
        content.stream()
            .map(
                r ->
                    RefundRequestMapper.toResponse(
                        r,
                        eventsById.get(r.getEventId()),
                        sessionsById,
                        organizationNames.get(r.getOrgId())))
            .toList();
    return PageResponse.of(items, query.getPage(), query.getSize(), total);
  }

  @Override
  public RefundRequestResponse getForAdmin(UUID refundRequestId) {
    return toResponse(requireRequest(refundRequestId));
  }

  @Override
  @Transactional
  public RefundRequestResponse approve(
      UUID adminId, UUID refundRequestId, ApproveRefundRequestRequest request) {
    requirePending(requireRequest(refundRequestId));
    PlatformConfig finance =
        platformConfigs
            .findByKey(RefundImpactServiceImpl.FINANCE_DEFAULTS_KEY)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE));
    Instant now = Instant.now();
    String note = request == null ? null : blankToNull(request.getNote());

    RefundRequest approved =
        transition(
            refundRequestId,
            new Update()
                .set("status", RefundRequest.Status.APPROVED)
                .set(
                    "review",
                    RefundRequest.Review.builder()
                        .decision(RefundRequest.Status.APPROVED)
                        .reviewedBy(adminId)
                        .reviewedAt(now)
                        .note(note)
                        .build())
                .set("feeConfigVersion", finance.getFinanceConfigVersion())
                .set("updatedAt", now));

    Event event = events.findById(approved.getEventId()).orElse(null);
    if (approved.getReasonType().cancelsSessions()) {
      cancelSessions(approved, now);
    }
    if (approved.getReasonType() == OrganizerRefundReasonType.EVENT_CANCELLED) {
      cancelEvent(approved, now);
    }

    outboxWriter.enqueueRefundRequestEvent(
        refundRequestId,
        ORGANIZER_REFUND_APPROVED,
        new OrganizerRefundApprovedPayload(
            refundRequestId,
            approved.getOrgId(),
            approved.getEventId(),
            approved.getSessionIds(),
            approved.getReasonType(),
            approved.getAnnouncementText(),
            adminId,
            now,
            finance.getFinanceConfigVersion(),
            finance.getCurrency() == null ? DEFAULT_CURRENCY : finance.getCurrency()));
    if (event != null) {
      afterCommitExecutor.executeAfterCommit(
          () -> {
            publicEventCache.evictDetail(event.getSlug());
            eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(event.getId()));
          });
    }
    log.info("Refund request {} approved by admin {}", refundRequestId, adminId);
    return RefundRequestMapper.toResponse(
        approved, event, loadSessions(approved.getSessionIds()), organizationName(approved));
  }

  @Override
  @Transactional
  public RefundRequestResponse reject(
      UUID adminId, UUID refundRequestId, RejectRefundRequestRequest request) {
    requirePending(requireRequest(refundRequestId));
    Instant now = Instant.now();
    String reason = request.getReason().trim();

    RefundRequest rejected =
        transition(
            refundRequestId,
            new Update()
                .set("status", RefundRequest.Status.REJECTED)
                .set(
                    "review",
                    RefundRequest.Review.builder()
                        .decision(RefundRequest.Status.REJECTED)
                        .reviewedBy(adminId)
                        .reviewedAt(now)
                        .note(reason)
                        .build())
                .set("updatedAt", now));
    // A rejected request no longer holds its sessions; their sales stay paused on purpose.
    claims.deleteByRefundRequestId(refundRequestId);

    outboxWriter.enqueueRefundRequestEvent(
        refundRequestId,
        ORGANIZER_REFUND_REJECTED,
        new OrganizerRefundRejectedPayload(
            refundRequestId,
            rejected.getOrgId(),
            rejected.getEventId(),
            rejected.getSessionIds(),
            adminId,
            reason,
            now));
    log.info("Refund request {} rejected by admin {}", refundRequestId, adminId);
    return toResponse(rejected);
  }

  private List<EventSession> resolveScope(UUID eventId, CreateRefundRequestRequest request) {
    if (request.getScope() == RefundRequest.Scope.EVENT) {
      if (request.getSessionIds() != null && !request.getSessionIds().isEmpty()) {
        throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SCOPE_INVALID);
      }
      return scopeResolver.allSessions(eventId);
    }
    return scopeResolver.selectedSessions(eventId, request.getSessionIds());
  }

  private static void validateReasonType(
      RefundRequest.Scope scope, OrganizerRefundReasonType reasonType) {
    boolean mismatch =
        (reasonType == OrganizerRefundReasonType.EVENT_CANCELLED
                && scope != RefundRequest.Scope.EVENT)
            || (reasonType == OrganizerRefundReasonType.SESSION_CANCELLED
                && scope != RefundRequest.Scope.SESSIONS);
    if (mismatch) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID);
    }
  }

  /**
   * Inserts one claim per session in id order. A session claimed by another unfinished request
   * fails with a duplicate key; one being claimed concurrently fails with a write conflict.
   */
  private void claimSessions(
      UUID refundRequestId, UUID eventId, List<String> sortedSessionIds, Instant now) {
    for (String sessionId : sortedSessionIds) {
      try {
        mongoTemplate.insert(
            RefundRequestSessionClaim.builder()
                .sessionId(sessionId)
                .refundRequestId(refundRequestId)
                .eventId(eventId)
                .claimedAt(now)
                .build());
      } catch (DataAccessException exception) {
        if (isClaimConflict(exception)) {
          throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_SCOPE_CONFLICT);
        }
        throw exception;
      }
    }
  }

  private static boolean isClaimConflict(DataAccessException exception) {
    if (exception instanceof DuplicateKeyException || isWriteConflict(exception)) {
      return true;
    }
    for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
      if (cause instanceof MongoException mongo && mongo.getCode() == MONGO_DUPLICATE_KEY) {
        return true;
      }
    }
    return false;
  }

  private static boolean isWriteConflict(DataAccessException exception) {
    for (Throwable cause = exception; cause != null; cause = cause.getCause()) {
      if (cause instanceof MongoException mongo && mongo.getCode() == MONGO_WRITE_CONFLICT) {
        return true;
      }
    }
    return false;
  }

  /** Compensation of the Analytics hold when Catalog cannot keep the request. */
  private void releaseHoldUnlessCommitted(UUID refundRequestId) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCompletion(int status) {
            if (status != STATUS_COMMITTED) {
              log.warn("Refund request {} not stored; releasing its hold", refundRequestId);
              settlementHoldAdapter.releaseRefundHoldQuietly(refundRequestId);
            }
          }
        });
  }

  /** Pauses the sessions that can still sell tickets; finished sessions keep their history. */
  private List<String> pauseSales(
      List<EventSession> scopeSessions, UUID refundRequestId, Instant now) {
    List<String> sellable =
        scopeSessions.stream()
            .filter(s -> s.getStatus() == EventSessionStatus.SCHEDULED)
            .filter(s -> s.getStartsAt() == null || s.getStartsAt().isAfter(now))
            .filter(s -> !s.isSalePaused())
            .map(EventSession::getId)
            .toList();
    if (sellable.isEmpty()) {
      return List.of();
    }
    mongoTemplate.updateMulti(
        Query.query(Criteria.where("_id").in(sellable).and("isSalePaused").ne(true)),
        new Update()
            .set("isSalePaused", true)
            .set("salePausedAt", now)
            .set("salePausedByRefundRequestId", refundRequestId)
            .set("updatedAt", now),
        EventSession.class);
    return sellable;
  }

  /**
   * Cancelling reasons also cover sessions already marked COMPLETED: an interrupted session has
   * usually passed its end time by approval, and only ORGANIZER_COMPENSATION keeps COMPLETED
   * (organizer-refund-request-flow.md 1.1).
   */
  private void cancelSessions(RefundRequest request, Instant now) {
    mongoTemplate.updateMulti(
        Query.query(
            Criteria.where("_id")
                .in(request.getSessionIds())
                .and("status")
                .in(EventSessionStatus.SCHEDULED, EventSessionStatus.COMPLETED)),
        new Update()
            .set("status", EventSessionStatus.CANCELLED)
            .set(
                "cancellation",
                EventSession.CancellationInfo.builder()
                    .cancelledAt(now)
                    .reason(request.getReason())
                    .build())
            .set("updatedAt", now),
        EventSession.class);
  }

  private void cancelEvent(RefundRequest request, Instant now) {
    mongoTemplate.updateFirst(
        Query.query(
            Criteria.where("_id")
                .is(request.getEventId())
                .and("deletedAt")
                .is(null)
                .and("status")
                .in(CANCELLABLE_EVENT_STATUSES)),
        new Update()
            .set("status", EventStatus.CANCELLED)
            .set(
                "cancellation",
                Event.CancellationInfo.builder()
                    .cancelledBy(request.getSubmittedBy())
                    .cancelledAt(now)
                    .reason(request.getReason())
                    .announcementText(request.getAnnouncementText())
                    .build())
            .set("updatedAt", now)
            .inc("revision", 1L),
        Event.class);
  }

  /**
   * Moves a PENDING_APPROVAL request. A decision committed first makes the filter miss; one still
   * in flight makes MongoDB abort this transaction with a write conflict. Both mean another admin
   * decided first.
   */
  private RefundRequest transition(UUID refundRequestId, Update update) {
    RefundRequest updated;
    try {
      updated =
          mongoTemplate.findAndModify(
              Query.query(
                  Criteria.where("_id")
                      .is(refundRequestId)
                      .and("status")
                      .is(RefundRequest.Status.PENDING_APPROVAL)),
              update,
              FindAndModifyOptions.options().returnNew(true),
              RefundRequest.class);
    } catch (DataAccessException exception) {
      if (isWriteConflict(exception)) {
        throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_STATUS_INVALID);
      }
      throw exception;
    }
    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_STATUS_INVALID);
    }
    return updated;
  }

  private RefundRequest requireRequest(UUID refundRequestId) {
    return refundRequests
        .findById(refundRequestId)
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_REFUND_REQUEST_NOT_FOUND));
  }

  private static void requirePending(RefundRequest request) {
    if (request.getStatus() != RefundRequest.Status.PENDING_APPROVAL) {
      throw new EventException(ErrorCode.CATALOG_REFUND_REQUEST_STATUS_INVALID);
    }
  }

  /** Admin view of one request, with the organization name read from Identity. */
  private RefundRequestResponse toResponse(RefundRequest request) {
    return RefundRequestMapper.toResponse(
        request,
        events.findById(request.getEventId()).orElse(null),
        loadSessions(request.getSessionIds()),
        organizationName(request));
  }

  private String organizationName(RefundRequest request) {
    return organizationDirectory
        .findDisplayNames(List.of(request.getOrgId()))
        .get(request.getOrgId());
  }

  private PageResponse<RefundRequestResponse> toPage(
      Page<RefundRequest> page, Map<UUID, Event> eventsById) {
    Map<String, EventSession> sessionsById =
        loadSessions(page.getContent().stream().flatMap(r -> r.getSessionIds().stream()).toList());
    List<RefundRequestResponse> items =
        page.getContent().stream()
            .map(
                r ->
                    RefundRequestMapper.toResponse(r, eventsById.get(r.getEventId()), sessionsById))
            .toList();
    return PageResponse.of(items, page.getNumber(), page.getSize(), page.getTotalElements());
  }

  private Map<UUID, Event> loadEvents(Collection<UUID> eventIds) {
    if (eventIds.isEmpty()) {
      return Map.of();
    }
    return events.findAllById(eventIds).stream()
        .collect(Collectors.toMap(Event::getId, Function.identity()));
  }

  private Map<String, EventSession> loadSessions(Collection<String> sessionIds) {
    if (sessionIds == null || sessionIds.isEmpty()) {
      return Map.of();
    }
    return byId(sessions.findAllById(Set.copyOf(sessionIds)));
  }

  private static Map<String, EventSession> byId(List<EventSession> list) {
    return list.stream().collect(Collectors.toMap(EventSession::getId, Function.identity()));
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
