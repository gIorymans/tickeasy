package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionSummaryResponse;
import com.tickeasy.catalog.model.dto.event.AdminSubmissionListQuery;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.EventSubmissionService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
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

/** Handles event approval submissions by organizers and queue management for administrators. */
@Service
@RequiredArgsConstructor
public class EventSubmissionServiceImpl implements EventSubmissionService {

  private static final int DEFAULT_PAGE_SIZE = 20;

  private final EventAccessLoader eventAccessLoader;
  private final EventSessionRepository eventSessionRepository;
  private final MongoTemplate mongoTemplate;
  private final LocalizedTextMapper localizedTextMapper;

  @Override
  @Transactional
  public EventSubmissionResponse submit(UUID organizationId, UUID actorId, UUID eventId) {
    // Event managers may submit the events assigned to them, not only the organization manager.
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);

    if (event.getStatus() != EventStatus.DRAFT && event.getStatus() != EventStatus.REJECTED) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SUBMIT_INVALID_STATUS);
    }

    validateEventCompleteness(event);

    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("orgId")
                .is(organizationId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("status")
                .in(List.of(EventStatus.DRAFT, EventStatus.REJECTED)));

    ApprovalInfo approval =
        ApprovalInfo.builder()
            .status(ApprovalStatus.PENDING)
            .submittedBy(actorId)
            .submittedAt(now)
            .build();

    Update update =
        new Update()
            .set("status", EventStatus.PENDING_APPROVAL)
            .set("approval", approval)
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    return toResponse(updated);
  }

  @Override
  @Transactional
  public EventSubmissionResponse cancelSubmission(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, true);

    if (event.getStatus() != EventStatus.PENDING_APPROVAL
        || event.getApproval() == null
        || event.getApproval().getStatus() != ApprovalStatus.PENDING) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
    }

    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("orgId")
                .is(organizationId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("status")
                .is(EventStatus.PENDING_APPROVAL)
                .and("approval.status")
                .is(ApprovalStatus.PENDING));

    Update update =
        new Update()
            .set("status", EventStatus.DRAFT)
            .unset("approval")
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
    }

    return toResponse(updated);
  }

  @Override
  public EventSubmissionResponse getCurrentSubmission(
      UUID organizationId, UUID actorId, UUID eventId) {
    Event event = eventAccessLoader.load(organizationId, actorId, eventId, false);
    return toResponse(event);
  }

  @Override
  public PageResponse<AdminEventSubmissionSummaryResponse> listAdminSubmissions(
      UUID adminId, AdminSubmissionListQuery query) {
    Criteria criteria = Criteria.where("deletedAt").is(null);

    if (query.getStatus() != null) {
      criteria.and("approval.status").is(query.getStatus());
      if (query.getStatus() == ApprovalStatus.PENDING
          || query.getStatus() == ApprovalStatus.IN_REVIEW) {
        criteria.and("status").is(EventStatus.PENDING_APPROVAL);
      }
    } else {
      criteria.and("approval").ne(null);
    }

    if (Boolean.TRUE.equals(query.getAssignedToMe())) {
      criteria.and("approval.assignedAdminId").is(adminId);
    }

    int page = Math.max(0, query.getPage());
    int size = query.getSize() < 1 ? DEFAULT_PAGE_SIZE : query.getSize();

    Pageable pageable =
        PageRequest.of(page, size, Sort.by(Sort.Direction.ASC, "approval.submittedAt"));

    Query findQuery = Query.query(criteria).with(pageable);
    List<Event> events = mongoTemplate.find(findQuery, Event.class);
    long total = mongoTemplate.count(Query.query(criteria), Event.class);

    List<AdminEventSubmissionSummaryResponse> content =
        events.stream().map(this::toSummaryResponse).toList();

    return PageResponse.of(content, page, size, total);
  }

  private void validateEventCompleteness(Event event) {
    if (event.getBannerUrl() == null || event.getBannerUrl().isBlank()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_BANNER_REQUIRED);
    }

    if (event.getSaleStartAt() == null
        || event.getSaleEndAt() == null
        || !event.getSaleEndAt().isAfter(event.getSaleStartAt())) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SALE_WINDOW_REQUIRED);
    }

    List<EventSession> sessions =
        eventSessionRepository.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
            event.getId());
    if (sessions == null || sessions.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SESSIONS_REQUIRED);
    }

    if (event.getTicketClasses() == null || event.getTicketClasses().isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_TICKET_TYPES_REQUIRED);
    }
  }

  private EventSubmissionResponse toResponse(Event event) {
    ApprovalInfo approval = event.getApproval();
    return new EventSubmissionResponse(
        event.getId().toString(),
        event.getStatus(),
        approval != null ? approval.getStatus() : null,
        approval != null ? approval.getSubmittedBy() : null,
        approval != null ? approval.getSubmittedAt() : null,
        approval != null ? approval.getAssignedAdminId() : null,
        approval != null ? approval.getClaimedAt() : null,
        approval != null ? approval.getReviewedBy() : null,
        approval != null ? approval.getReviewedAt() : null,
        approval != null ? approval.getReviewNote() : null,
        event.getRevision());
  }

  private AdminEventSubmissionSummaryResponse toSummaryResponse(Event event) {
    ApprovalInfo approval = event.getApproval();
    return new AdminEventSubmissionSummaryResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getSlug(),
        localizedTextMapper.toResponse(event.getName()),
        event.getStatus(),
        approval != null ? approval.getStatus() : null,
        approval != null ? approval.getSubmittedBy() : null,
        approval != null ? approval.getSubmittedAt() : null,
        approval != null ? approval.getAssignedAdminId() : null,
        approval != null ? approval.getClaimedAt() : null,
        event.getRevision());
  }
}
