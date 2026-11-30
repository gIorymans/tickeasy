package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.catalog.model.dto.event.AdminEventReviewCountsResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterChangeResponse;
import com.tickeasy.catalog.model.dto.parameter.SystemParameterGroupResponse;
import com.tickeasy.catalog.model.dto.parameter.UpdateSystemParameterValuesRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.service.AdminSystemParameterService;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.util.BusinessDays;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.bson.Document;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.dao.support.PersistenceExceptionTranslator;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;

class AdminEventReviewCountsServiceImplTest {

  private FakeMongoTemplate mongoTemplate;
  private FakeAdminSystemParameterService parameterService;
  private AdminEventReviewCountsServiceImpl service;

  @BeforeEach
  void setUp() {
    mongoTemplate = new FakeMongoTemplate();
    parameterService = new FakeAdminSystemParameterService();
    service = new AdminEventReviewCountsServiceImpl(mongoTemplate, parameterService);
  }

  @Test
  @DisplayName("counts both queues, separating pending, unclaimed and overdue items")
  void countsSubmissionsAndChangeRequestsSeparately() {
    mongoTemplate.queue(Event.class, 3, 2, 1);
    mongoTemplate.queue(EventChangeRequest.class, 2, 2, 1);
    Instant before = Instant.now();

    AdminEventReviewCountsResponse response = service.getCounts();

    Instant after = Instant.now();
    assertThat(response.eventSubmissions())
        .isEqualTo(new AdminEventReviewCountsResponse.QueueCount(3, 2, 1));
    assertThat(response.eventChangeRequests())
        .isEqualTo(new AdminEventReviewCountsResponse.QueueCount(2, 2, 1));
    assertThat(response.slaBusinessDays()).isEqualTo(2);

    Document openSubmissions = mongoTemplate.queries.get(0).getQueryObject();
    assertSubmissionFilter(openSubmissions);
    assertThat(inList(openSubmissions, "approval.status"))
        .containsExactly(ApprovalStatus.PENDING, ApprovalStatus.IN_REVIEW);
    Document unclaimedSubmissions = mongoTemplate.queries.get(1).getQueryObject();
    assertSubmissionFilter(unclaimedSubmissions);
    assertThat(unclaimedSubmissions.get("approval.status")).isEqualTo(ApprovalStatus.PENDING);
    Document overdueSubmissions = mongoTemplate.queries.get(2).getQueryObject();
    assertSubmissionFilter(overdueSubmissions);
    assertThat(inList(overdueSubmissions, "approval.status"))
        .containsExactly(ApprovalStatus.PENDING, ApprovalStatus.IN_REVIEW);

    Document openChangeRequests = mongoTemplate.queries.get(3).getQueryObject();
    assertThat(inList(openChangeRequests, "status"))
        .containsExactly(EventChangeRequest.Status.PENDING, EventChangeRequest.Status.IN_REVIEW);
    assertThat(openChangeRequests.keySet()).containsExactly("status");
    Document unclaimedChangeRequests = mongoTemplate.queries.get(4).getQueryObject();
    assertThat(unclaimedChangeRequests.get("status")).isEqualTo(EventChangeRequest.Status.PENDING);
    assertThat(unclaimedChangeRequests.keySet()).containsExactly("status");
    Document overdueChangeRequests = mongoTemplate.queries.get(5).getQueryObject();
    assertThat(inList(overdueChangeRequests, "status"))
        .containsExactly(EventChangeRequest.Status.PENDING, EventChangeRequest.Status.IN_REVIEW);
    assertThat(overdueChangeRequests.keySet()).containsExactly("status", "submittedAt");

    Instant submissionThreshold = ltInstant(mongoTemplate.queries.get(2), "approval.submittedAt");
    Instant changeRequestThreshold = ltInstant(mongoTemplate.queries.get(5), "submittedAt");
    assertThat(submissionThreshold)
        .isBetween(BusinessDays.minus(before, 2), BusinessDays.minus(after, 2));
    assertThat(changeRequestThreshold)
        .isBetween(BusinessDays.minus(before, 2), BusinessDays.minus(after, 2));
    assertThat(mongoTemplate.entityClasses)
        .containsExactly(
            Event.class,
            Event.class,
            Event.class,
            EventChangeRequest.class,
            EventChangeRequest.class,
            EventChangeRequest.class);
  }

  @Test
  @DisplayName("empty queues return zero counts and the default two business days")
  void emptyQueuesReturnZeros() {
    mongoTemplate.queue(Event.class, 0, 0, 0);
    mongoTemplate.queue(EventChangeRequest.class, 0, 0, 0);

    AdminEventReviewCountsResponse response = service.getCounts();

    assertThat(response.eventSubmissions())
        .isEqualTo(new AdminEventReviewCountsResponse.QueueCount(0, 0, 0));
    assertThat(response.eventChangeRequests())
        .isEqualTo(new AdminEventReviewCountsResponse.QueueCount(0, 0, 0));
    assertThat(response.slaBusinessDays()).isEqualTo(2);
  }

  @Test
  @DisplayName("the operations parameter moves the overdue threshold and is echoed back")
  void configuredSlaChangesTheThreshold() {
    parameterService.values.put("eventReviewSlaBusinessDays", 5);
    mongoTemplate.queue(Event.class, 0, 0, 0);
    mongoTemplate.queue(EventChangeRequest.class, 0, 0, 1);
    Instant before = Instant.now();

    AdminEventReviewCountsResponse response = service.getCounts();

    Instant after = Instant.now();
    assertThat(response.slaBusinessDays()).isEqualTo(5);
    assertThat(ltInstant(mongoTemplate.queries.get(2), "approval.submittedAt"))
        .isBetween(BusinessDays.minus(before, 5), BusinessDays.minus(after, 5));
    assertThat(ltInstant(mongoTemplate.queries.get(5), "submittedAt"))
        .isBetween(BusinessDays.minus(before, 5), BusinessDays.minus(after, 5));
  }

  @Test
  @DisplayName("an operations group without the SLA key falls back to the definition default")
  void missingStoredValueFallsBackToDefinitionDefault() {
    mongoTemplate.queue(Event.class, 0, 0, 0);
    mongoTemplate.queue(EventChangeRequest.class, 0, 0, 0);

    assertThat(service.getCounts().slaBusinessDays()).isEqualTo(2);
  }

  @SuppressWarnings("unchecked")
  private static List<Object> inList(Document queryObject, String field) {
    return (List<Object>) ((Document) queryObject.get(field)).get("$in");
  }

  private static void assertSubmissionFilter(Document queryObject) {
    assertThat(queryObject.containsKey("deletedAt")).isTrue();
    assertThat(queryObject.get("deletedAt")).isNull();
    assertThat(queryObject.get("status")).isEqualTo(EventStatus.PENDING_APPROVAL);
  }

  private static Instant ltInstant(Query query, String field) {
    Object value = ((Document) query.getQueryObject().get(field)).get("$lt");
    if (value instanceof Instant instant) {
      return instant;
    }
    return ((Date) value).toInstant();
  }

  static class FakeMongoTemplate extends MongoTemplate {
    final List<Query> queries = new ArrayList<>();
    final List<Class<?>> entityClasses = new ArrayList<>();
    final Map<Class<?>, Deque<Long>> counts = new HashMap<>();

    FakeMongoTemplate() {
      super(createDummyFactory());
    }

    void queue(Class<?> entityClass, long... values) {
      Deque<Long> queue = counts.computeIfAbsent(entityClass, key -> new ArrayDeque<>());
      for (long value : values) {
        queue.add(value);
      }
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
    public long count(Query query, Class<?> entityClass) {
      queries.add(query);
      entityClasses.add(entityClass);
      Deque<Long> queue = counts.get(entityClass);
      return queue == null ? 0 : queue.poll();
    }
  }

  static class FakeAdminSystemParameterService implements AdminSystemParameterService {
    final Map<String, Integer> values = new LinkedHashMap<>();

    @Override
    public SystemParameterGroupResponse getGroup(String groupCode) {
      return new SystemParameterGroupResponse("operations", values, null, null);
    }

    @Override
    public SystemParameterGroupResponse updateGroup(
        UUID adminId, String groupCode, UpdateSystemParameterValuesRequest request) {
      throw new UnsupportedOperationException();
    }

    @Override
    public PageResponse<SystemParameterChangeResponse> listHistory(
        String groupCode, PageRequest pageRequest) {
      throw new UnsupportedOperationException();
    }
  }
}
