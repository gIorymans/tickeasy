package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.AdminEventReviewCountsResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.enums.PlatformSystemParameterGroup;
import com.tickeasy.catalog.service.AdminEventReviewCountsService;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.util.BusinessDays;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class AdminEventReviewCountsServiceImpl implements AdminEventReviewCountsService {

  private static final String SLA_KEY = "eventReviewSlaBusinessDays";
  private static final List<ApprovalStatus> OPEN_APPROVAL_STATUSES =
      List.of(ApprovalStatus.PENDING, ApprovalStatus.IN_REVIEW);
  private static final List<EventChangeRequest.Status> OPEN_CHANGE_REQUEST_STATUSES =
      List.of(EventChangeRequest.Status.PENDING, EventChangeRequest.Status.IN_REVIEW);

  private final MongoTemplate mongoTemplate;
  private final AdminSystemParameterService adminSystemParameterService;

  @Override
  public AdminEventReviewCountsResponse getCounts() {
    int slaBusinessDays = slaBusinessDays();
    Instant now = Instant.now();
    Instant overdueBefore = BusinessDays.minus(now, slaBusinessDays);

    Query submissions =
        Query.query(openApprovalCriteria().and("approval.status").in(OPEN_APPROVAL_STATUSES));
    Query unclaimedSubmissions =
        Query.query(openApprovalCriteria().and("approval.status").is(ApprovalStatus.PENDING));
    Query overdueSubmissions =
        Query.query(
            openApprovalCriteria()
                .and("approval.status")
                .in(OPEN_APPROVAL_STATUSES)
                .and("approval.submittedAt")
                .lt(overdueBefore));

    Query changeRequests = Query.query(Criteria.where("status").in(OPEN_CHANGE_REQUEST_STATUSES));
    Query unclaimedChangeRequests =
        Query.query(Criteria.where("status").is(EventChangeRequest.Status.PENDING));
    Query overdueChangeRequests =
        Query.query(
            Criteria.where("status")
                .in(OPEN_CHANGE_REQUEST_STATUSES)
                .and("submittedAt")
                .lt(overdueBefore));

    AdminEventReviewCountsResponse.QueueCount submissionCount =
        new AdminEventReviewCountsResponse.QueueCount(
            mongoTemplate.count(submissions, Event.class),
            mongoTemplate.count(unclaimedSubmissions, Event.class),
            mongoTemplate.count(overdueSubmissions, Event.class));
    AdminEventReviewCountsResponse.QueueCount changeRequestCount =
        new AdminEventReviewCountsResponse.QueueCount(
            mongoTemplate.count(changeRequests, EventChangeRequest.class),
            mongoTemplate.count(unclaimedChangeRequests, EventChangeRequest.class),
            mongoTemplate.count(overdueChangeRequests, EventChangeRequest.class));

    return new AdminEventReviewCountsResponse(submissionCount, changeRequestCount, slaBusinessDays);
  }

  private int slaBusinessDays() {
    Integer configured =
        adminSystemParameterService
            .getGroup(PlatformSystemParameterGroup.OPERATIONS.getCode())
            .values()
            .get(SLA_KEY);
    if (configured != null) {
      return configured;
    }
    return PlatformSystemParameterGroup.OPERATIONS.definition(SLA_KEY).defaultValue();
  }

  private Criteria openApprovalCriteria() {
    return Criteria.where("deletedAt").is(null).and("status").is(EventStatus.PENDING_APPROVAL);
  }
}
