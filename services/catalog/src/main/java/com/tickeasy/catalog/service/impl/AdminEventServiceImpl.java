package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse.Approval;
import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse.ContentRemoval;
import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse.ReviewHistoryEntry;
import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventChangeRequestRepository;
import com.tickeasy.catalog.service.AdminEventService;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AdminEventServiceImpl implements AdminEventService {

  private static final int DEFAULT_PAGE_SIZE = 20;
  private static final int MAX_PAGE_SIZE = 100;
  private static final int REVIEW_HISTORY_LIMIT = 50;
  private static final Sort NEWEST_FIRST =
      Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("_id"));
  private static final String[] SUMMARY_FIELDS = {
    "orgId",
    "slug",
    "name",
    "bannerUrl",
    "status",
    "isSalePaused",
    "saleStartAt",
    "saleEndAt",
    "createdAt",
    "feeRateBp",
    "feeSource",
    "feeLockedAt",
    "firstApprovedAt"
  };

  private final MongoTemplate mongoTemplate;
  private final EventChangeRequestRepository changeRequests;
  private final LocalizedTextMapper localizedTextMapper;
  private final EventMapper eventMapper;

  @Override
  public PageResponse<AdminEventSummaryResponse> list(AdminEventListQuery query) {
    Criteria criteria = Criteria.where("deletedAt").is(null);
    if (query.getOrgId() != null) {
      criteria.and("orgId").is(parseUuid(query.getOrgId()));
    }
    if (query.getStatus() != null) {
      criteria.and("status").is(parseStatus(query.getStatus()));
    }
    if (query.getQ() != null && !query.getQ().isBlank()) {
      Pattern keyword =
          Pattern.compile(Pattern.quote(query.getQ().trim()), Pattern.CASE_INSENSITIVE);
      Criteria matches =
          new Criteria()
              .orOperator(
                  Criteria.where("name.vi").regex(keyword),
                  Criteria.where("name.en").regex(keyword),
                  Criteria.where("slug").regex(keyword));
      criteria = new Criteria().andOperator(criteria, matches);
    }

    int page = Math.max(0, query.getPage());
    int size = query.getSize() < 1 ? DEFAULT_PAGE_SIZE : Math.min(query.getSize(), MAX_PAGE_SIZE);
    Query findQuery = Query.query(criteria).with(PageRequest.of(page, size, NEWEST_FIRST));
    findQuery.fields().include(SUMMARY_FIELDS);
    List<Event> events = mongoTemplate.find(findQuery, Event.class);
    long total = mongoTemplate.count(Query.query(criteria), Event.class);
    List<AdminEventSummaryResponse> content = events.stream().map(this::toSummary).toList();
    return PageResponse.of(content, page, size, total);
  }

  @Override
  public AdminEventDetailResponse getDetail(UUID eventId) {
    Event event =
        mongoTemplate.findOne(
            Query.query(Criteria.where("_id").is(eventId).and("deletedAt").is(null)), Event.class);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }
    List<EventChangeRequest> eventChangeRequests =
        changeRequests.findByEventIdOrderBySubmittedAtDesc(eventId);
    boolean feeLocked = event.getFirstApprovedAt() != null;
    return new AdminEventDetailResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getSlug(),
        localizedTextMapper.toResponse(event.getName()),
        event.getBannerUrl(),
        eventMapper.toVenueResponse(event.getVenue()),
        event.getStatus(),
        event.isSalePaused(),
        event.getPausedBy(),
        event.getPausedByRole(),
        event.getPausedAt(),
        event.getPauseReason(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getCreatedAt(),
        event.getUpdatedAt(),
        feeLocked ? event.getFeeRateBp() : null,
        feeLocked ? event.getFeeSource() : null,
        feeLocked ? event.getFeeLockedAt() : null,
        feeLocked ? event.getFirstApprovedAt() : null,
        toApproval(event.getApproval()),
        toContentRemoval(event.getContentRemoval()),
        toReviewHistory(event, eventChangeRequests));
  }

  private AdminEventSummaryResponse toSummary(Event event) {
    boolean feeLocked = event.getFirstApprovedAt() != null;
    return new AdminEventSummaryResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getSlug(),
        localizedTextMapper.toResponse(event.getName()),
        event.getBannerUrl(),
        event.getStatus(),
        event.isSalePaused(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getCreatedAt(),
        feeLocked ? event.getFeeRateBp() : null,
        feeLocked ? event.getFeeSource() : null,
        feeLocked ? event.getFeeLockedAt() : null,
        feeLocked ? event.getFirstApprovedAt() : null);
  }

  private Approval toApproval(ApprovalInfo approval) {
    if (approval == null) {
      return null;
    }
    return new Approval(
        approval.getStatus(),
        approval.getSubmittedBy(),
        approval.getSubmittedAt(),
        approval.getAssignedAdminId(),
        approval.getClaimedAt(),
        approval.getReviewedBy(),
        approval.getReviewedAt(),
        approval.getReviewNote());
  }

  private ContentRemoval toContentRemoval(Event.ContentRemovalInfo removal) {
    if (removal == null) {
      return null;
    }
    return new ContentRemoval(
        removal.getRemovedBy(),
        removal.getRemovedAt(),
        removal.getReason(),
        removal.getRemovedFields() == null ? List.of() : removal.getRemovedFields());
  }

  private List<ReviewHistoryEntry> toReviewHistory(
      Event event, List<EventChangeRequest> eventChangeRequests) {
    List<ReviewHistoryEntry> entries = new ArrayList<>();
    ApprovalInfo approval = event.getApproval();
    if (approval != null && approval.getSubmittedAt() != null) {
      entries.add(
          new ReviewHistoryEntry(
              "SUBMISSION",
              event.getId().toString(),
              approval.getStatus() == null ? null : approval.getStatus().name(),
              approval.getSubmittedBy(),
              approval.getSubmittedAt(),
              approval.getReviewedBy(),
              approval.getReviewedAt(),
              approval.getReviewNote(),
              List.of()));
    }
    if (eventChangeRequests != null) {
      for (EventChangeRequest request : eventChangeRequests) {
        entries.add(
            new ReviewHistoryEntry(
                "CHANGE_REQUEST",
                request.getId() == null ? null : request.getId().toHexString(),
                request.getStatus() == null ? null : request.getStatus().name(),
                request.getSubmittedBy(),
                request.getSubmittedAt(),
                request.getReviewedBy(),
                request.getReviewedAt(),
                request.getReviewNote(),
                request.getRequestedChanges() == null
                    ? List.of()
                    : request.getRequestedChanges().keySet().stream().sorted().toList()));
      }
    }
    entries.sort(
        (left, right) -> {
          Instant leftAt = left.submittedAt() == null ? Instant.EPOCH : left.submittedAt();
          Instant rightAt = right.submittedAt() == null ? Instant.EPOCH : right.submittedAt();
          int byTime = rightAt.compareTo(leftAt);
          if (byTime != 0) {
            return byTime;
          }
          String leftRef = left.refId() == null ? "" : left.refId();
          String rightRef = right.refId() == null ? "" : right.refId();
          return rightRef.compareTo(leftRef);
        });
    return entries.size() <= REVIEW_HISTORY_LIMIT
        ? entries
        : new ArrayList<>(entries.subList(0, REVIEW_HISTORY_LIMIT));
  }

  private static UUID parseUuid(String value) {
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException ex) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SEARCH_FILTER_INVALID);
    }
  }

  private static EventStatus parseStatus(String value) {
    try {
      return EventStatus.valueOf(value);
    } catch (IllegalArgumentException ex) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATUS_INVALID);
    }
  }
}
