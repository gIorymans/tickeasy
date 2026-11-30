package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventListQuery;
import com.tickeasy.catalog.model.dto.event.AdminEventSummaryResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.Event.EventBuilder;
import com.tickeasy.catalog.model.entity.EventChangeRequest;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.repository.EventChangeRequestRepository;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.bson.Document;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Query;

class AdminEventServiceImplTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ADMIN_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final Instant SUBMITTED_AT = Instant.parse("2026-11-20T03:00:00Z");

  private MongoTemplate mongoTemplate;
  private EventChangeRequestRepository changeRequests;
  private AdminEventServiceImpl service;

  @BeforeEach
  void setUp() {
    mongoTemplate = mock(MongoTemplate.class);
    changeRequests = mock(EventChangeRequestRepository.class);
    service =
        new AdminEventServiceImpl(
            mongoTemplate,
            changeRequests,
            new LocalizedTextMapper(),
            new EventMapper(new LocalizedTextMapper()));
  }

  @Test
  @DisplayName("lists events with keyword, organizer, status, paging and locked fee")
  void listsEventsWithFilters() {
    Event event =
        event()
            .status(EventStatus.APPROVED)
            .isSalePaused(true)
            .feeRateBp(500)
            .feeSource(FeeSource.EVENT_OVERRIDE)
            .feeLockedAt(SUBMITTED_AT)
            .firstApprovedAt(SUBMITTED_AT)
            .build();
    when(mongoTemplate.find(any(Query.class), eq(Event.class))).thenReturn(List.of(event));
    when(mongoTemplate.count(any(Query.class), eq(Event.class))).thenReturn(1L);
    AdminEventListQuery query = new AdminEventListQuery(" rock ", ORG_ID.toString(), "APPROVED");
    query.setPage(1);
    query.setSize(10);

    PageResponse<AdminEventSummaryResponse> response = service.list(query);

    assertThat(response.getPage()).isEqualTo(1);
    assertThat(response.getSize()).isEqualTo(10);
    assertThat(response.getTotalElements()).isEqualTo(1);
    assertThat(response.getContent()).hasSize(1);
    AdminEventSummaryResponse row = response.getContent().get(0);
    assertThat(row.id()).isEqualTo(EVENT_ID.toString());
    assertThat(row.orgId()).isEqualTo(ORG_ID);
    assertThat(row.slug()).isEqualTo("rock-night");
    assertThat(row.name().vi()).isEqualTo("Rock Night");
    assertThat(row.status()).isEqualTo(EventStatus.APPROVED);
    assertThat(row.salePaused()).isTrue();
    assertThat(row.feeRateBp()).isEqualTo(500);
    assertThat(row.feeSource()).isEqualTo(FeeSource.EVENT_OVERRIDE);
    assertThat(row.feeLockedAt()).isEqualTo(SUBMITTED_AT);
    assertThat(row.firstApprovedAt()).isEqualTo(SUBMITTED_AT);

    Query findQuery = capturedFindQuery();
    List<Document> operands = filterOperands(findQuery);
    assertThat(operands).hasSize(2);
    Document filters = operands.get(0);
    assertThat(filters).containsKey("deletedAt");
    assertThat(filters.get("deletedAt")).isNull();
    assertThat(filters).containsEntry("orgId", ORG_ID);
    assertThat(filters).containsEntry("status", EventStatus.APPROVED);

    List<Document> keywordBranches = operands.get(1).getList("$or", Document.class);
    assertThat(keywordBranches).hasSize(3);
    assertThat(keywordBranches)
        .extracting(branch -> branch.keySet().iterator().next())
        .containsExactly("name.vi", "name.en", "slug");
    Pattern keyword = (Pattern) keywordBranches.get(0).get("name.vi");
    assertThat(keyword.pattern()).isEqualTo("\\Qrock\\E");
    assertThat(keyword.flags() & Pattern.CASE_INSENSITIVE).isEqualTo(Pattern.CASE_INSENSITIVE);

    assertThat(findQuery.getLimit()).isEqualTo(10);
    assertThat(findQuery.getSkip()).isEqualTo(10L);
    assertThat(findQuery.getSortObject()).containsEntry("createdAt", -1).containsEntry("_id", -1);
    assertThat(findQuery.getFieldsObject().keySet())
        .contains("orgId", "name", "firstApprovedAt")
        .doesNotContain("ticketClasses", "faqs");
  }

  @Test
  @DisplayName("an empty result set returns an empty page instead of failing")
  void emptyResultReturnsEmptyPage() {
    when(mongoTemplate.find(any(Query.class), eq(Event.class))).thenReturn(List.of());
    when(mongoTemplate.count(any(Query.class), eq(Event.class))).thenReturn(0L);

    PageResponse<AdminEventSummaryResponse> response = service.list(new AdminEventListQuery());

    assertThat(response.getContent()).isEmpty();
    assertThat(response.getTotalElements()).isZero();
    assertThat(response.getTotalPages()).isZero();
    Query findQuery = capturedFindQuery();
    assertThat(findQuery.getQueryObject()).containsOnlyKeys("deletedAt");
    assertThat(findQuery.getQueryObject().get("deletedAt")).isNull();
    assertThat(findQuery.getLimit()).isEqualTo(20);
  }

  @Test
  @DisplayName("a fee without the first approval timestamp is not reported as locked")
  void feeWithoutFirstApprovalIsNotLocked() {
    Event event =
        event()
            .feeRateBp(500)
            .feeSource(FeeSource.EVENT_OVERRIDE)
            .feeLockedAt(SUBMITTED_AT)
            .build();
    when(mongoTemplate.find(any(Query.class), eq(Event.class))).thenReturn(List.of(event));
    when(mongoTemplate.count(any(Query.class), eq(Event.class))).thenReturn(1L);
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(event);
    when(changeRequests.findByEventIdOrderBySubmittedAtDesc(EVENT_ID)).thenReturn(List.of());

    AdminEventSummaryResponse row = service.list(new AdminEventListQuery()).getContent().get(0);
    AdminEventDetailResponse detail = service.getDetail(EVENT_ID);

    assertThat(row.feeRateBp()).isNull();
    assertThat(row.feeSource()).isNull();
    assertThat(row.feeLockedAt()).isNull();
    assertThat(row.firstApprovedAt()).isNull();
    assertThat(detail.feeRateBp()).isNull();
    assertThat(detail.feeSource()).isNull();
    assertThat(detail.feeLockedAt()).isNull();
    assertThat(detail.firstApprovedAt()).isNull();
  }

  @Test
  @DisplayName("a keyword made of regex characters is escaped and matches case-insensitively")
  void regexCharactersInKeywordAreEscaped() {
    when(mongoTemplate.find(any(Query.class), eq(Event.class))).thenReturn(List.of());
    when(mongoTemplate.count(any(Query.class), eq(Event.class))).thenReturn(0L);

    PageResponse<AdminEventSummaryResponse> response =
        service.list(new AdminEventListQuery("(", null, null));

    assertThat(response.getContent()).isEmpty();
    List<Document> keywordBranches =
        filterOperands(capturedFindQuery()).get(1).getList("$or", Document.class);
    Pattern escaped = (Pattern) keywordBranches.get(0).get("name.vi");
    assertThat(escaped.pattern()).isEqualTo("\\Q(\\E");
    assertThat(escaped.flags() & Pattern.CASE_INSENSITIVE).isEqualTo(Pattern.CASE_INSENSITIVE);
  }

  @Test
  @DisplayName("a malformed organizer id is rejected before querying")
  void malformedOrganizerIdIsRejected() {
    assertThatThrownBy(() -> service.list(new AdminEventListQuery(null, "not-a-uuid", null)))
        .isInstanceOf(EventException.class)
        .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CATALOG_EVENT_SEARCH_FILTER_INVALID);
    assertThatThrownBy(() -> service.list(new AdminEventListQuery(null, " ", null)))
        .isInstanceOf(EventException.class)
        .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CATALOG_EVENT_SEARCH_FILTER_INVALID);
  }

  @Test
  @DisplayName("an unknown status is rejected before querying")
  void unknownStatusIsRejected() {
    assertThatThrownBy(() -> service.list(new AdminEventListQuery(null, null, "ARCHIVED")))
        .isInstanceOf(EventException.class)
        .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CATALOG_EVENT_STATUS_INVALID);
    assertThatThrownBy(() -> service.list(new AdminEventListQuery(null, null, "")))
        .isInstanceOf(EventException.class)
        .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CATALOG_EVENT_STATUS_INVALID);
  }

  @Test
  @DisplayName("detail merges the current submission and change requests into newest-first history")
  void detailMergesSubmissionAndChangeRequests() {
    Instant changeApprovedAt = SUBMITTED_AT.plusSeconds(7200);
    Instant oldRejectedAt = SUBMITTED_AT.minusSeconds(7200);
    Event event =
        event()
            .status(EventStatus.PUBLISHED)
            .isSalePaused(true)
            .pausedBy(ADMIN_ID)
            .pausedByRole(UserRole.PLATFORM_ADMIN)
            .pausedAt(Instant.parse("2026-11-25T02:00:00Z"))
            .pauseReason("Fraud investigation")
            .feeRateBp(500)
            .feeSource(FeeSource.EVENT_OVERRIDE)
            .feeLockedAt(SUBMITTED_AT)
            .firstApprovedAt(SUBMITTED_AT)
            .approval(
                ApprovalInfo.builder()
                    .status(ApprovalStatus.APPROVED)
                    .submittedBy(ORG_ID)
                    .submittedAt(SUBMITTED_AT)
                    .assignedAdminId(ADMIN_ID)
                    .claimedAt(SUBMITTED_AT.plusSeconds(60))
                    .reviewedBy(ADMIN_ID)
                    .reviewedAt(SUBMITTED_AT.plusSeconds(600))
                    .reviewNote("Looks good")
                    .build())
            .contentRemoval(
                Event.ContentRemovalInfo.builder()
                    .removedBy(ADMIN_ID)
                    .removedAt(Instant.parse("2026-11-26T02:00:00Z"))
                    .reason("Community standards")
                    .removedFields(List.of("bannerUrl"))
                    .build())
            .build();
    EventChangeRequest newer = changeRequest(changeApprovedAt, EventChangeRequest.Status.APPROVED);
    EventChangeRequest older = changeRequest(oldRejectedAt, EventChangeRequest.Status.REJECTED);
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(event);
    when(changeRequests.findByEventIdOrderBySubmittedAtDesc(EVENT_ID))
        .thenReturn(List.of(newer, older));

    AdminEventDetailResponse detail = service.getDetail(EVENT_ID);

    assertThat(detail.id()).isEqualTo(EVENT_ID.toString());
    assertThat(detail.name().vi()).isEqualTo("Rock Night");
    assertThat(detail.venue().city().code()).isEqualTo("HCM");
    assertThat(detail.status()).isEqualTo(EventStatus.PUBLISHED);
    assertThat(detail.salePaused()).isTrue();
    assertThat(detail.pauseReason()).isEqualTo("Fraud investigation");
    assertThat(detail.pausedByRole()).isEqualTo(UserRole.PLATFORM_ADMIN);
    assertThat(detail.feeRateBp()).isEqualTo(500);
    assertThat(detail.firstApprovedAt()).isEqualTo(SUBMITTED_AT);
    assertThat(detail.approval().reviewNote()).isEqualTo("Looks good");
    assertThat(detail.contentRemoval().removedFields()).containsExactly("bannerUrl");
    assertThat(detail.reviewHistory()).hasSize(3);
    assertThat(detail.reviewHistory().get(0).kind()).isEqualTo("CHANGE_REQUEST");
    assertThat(detail.reviewHistory().get(0).status()).isEqualTo("APPROVED");
    assertThat(detail.reviewHistory().get(0).changedFields()).containsExactly("name", "venue");
    assertThat(detail.reviewHistory().get(1).kind()).isEqualTo("SUBMISSION");
    assertThat(detail.reviewHistory().get(1).refId()).isEqualTo(EVENT_ID.toString());
    assertThat(detail.reviewHistory().get(1).changedFields()).isEmpty();
    assertThat(detail.reviewHistory().get(2).status()).isEqualTo("REJECTED");
  }

  @Test
  @DisplayName("detail without a submitted approval keeps only change request history")
  void detailWithoutApprovalKeepsOnlyChangeRequests() {
    Event event = event().approval(null).build();
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(event);
    when(changeRequests.findByEventIdOrderBySubmittedAtDesc(EVENT_ID))
        .thenReturn(List.of(changeRequest(SUBMITTED_AT, EventChangeRequest.Status.PENDING)));

    AdminEventDetailResponse detail = service.getDetail(EVENT_ID);

    assertThat(detail.approval()).isNull();
    assertThat(detail.contentRemoval()).isNull();
    assertThat(detail.feeRateBp()).isNull();
    assertThat(detail.firstApprovedAt()).isNull();
    assertThat(detail.reviewHistory()).hasSize(1);
    assertThat(detail.reviewHistory().get(0).kind()).isEqualTo("CHANGE_REQUEST");
  }

  @Test
  @DisplayName("an approval that was never submitted does not produce a history entry")
  void unsubmittedApprovalIsNotInHistory() {
    Event event =
        event()
            .approval(
                ApprovalInfo.builder().status(ApprovalStatus.PENDING).submittedAt(null).build())
            .build();
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(event);
    when(changeRequests.findByEventIdOrderBySubmittedAtDesc(EVENT_ID)).thenReturn(List.of());

    AdminEventDetailResponse detail = service.getDetail(EVENT_ID);

    assertThat(detail.approval()).isNotNull();
    assertThat(detail.reviewHistory()).isEmpty();
  }

  @Test
  @DisplayName("review history keeps at most the fifty newest entries")
  void reviewHistoryIsCappedAtFifty() {
    List<EventChangeRequest> requests = new ArrayList<>();
    for (int index = 0; index < 60; index++) {
      requests.add(
          changeRequest(SUBMITTED_AT.plusSeconds(index), EventChangeRequest.Status.APPROVED));
    }
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(event().build());
    when(changeRequests.findByEventIdOrderBySubmittedAtDesc(EVENT_ID)).thenReturn(requests);

    AdminEventDetailResponse detail = service.getDetail(EVENT_ID);

    assertThat(detail.reviewHistory()).hasSize(50);
    assertThat(detail.reviewHistory().get(0).submittedAt()).isEqualTo(SUBMITTED_AT.plusSeconds(59));
    assertThat(detail.reviewHistory().get(49).submittedAt())
        .isEqualTo(SUBMITTED_AT.plusSeconds(10));
  }

  @Test
  @DisplayName("a missing or deleted event is reported as not found")
  void missingEventIsNotFound() {
    when(mongoTemplate.findOne(any(Query.class), eq(Event.class))).thenReturn(null);

    assertThatThrownBy(() -> service.getDetail(EVENT_ID))
        .isInstanceOf(EventException.class)
        .hasFieldOrPropertyWithValue("errorCode", ErrorCode.CATALOG_EVENT_NOT_FOUND);
  }

  private Query capturedFindQuery() {
    ArgumentCaptor<Query> captor = ArgumentCaptor.forClass(Query.class);
    verify(mongoTemplate).find(captor.capture(), eq(Event.class));
    return captor.getValue();
  }

  private static List<Document> filterOperands(Query query) {
    return query.getQueryObject().getList("$and", Document.class);
  }

  private static EventBuilder event() {
    return Event.builder()
        .id(EVENT_ID)
        .orgId(ORG_ID)
        .slug("rock-night")
        .name(Category.LocalizedString.builder().vi("Rock Night").en("Rock Night EN").build())
        .bannerUrl("https://cdn.tickeasy.local/rock.jpg")
        .venue(
            Event.Venue.builder()
                .name(Category.LocalizedString.builder().vi("Nhà hát").en("Theatre").build())
                .city(
                    Event.City.builder()
                        .code("HCM")
                        .name(Category.LocalizedString.builder().vi("TP. HCM").en("HCM").build())
                        .build())
                .address(Category.LocalizedString.builder().vi("Quận 1").en("District 1").build())
                .location(Event.GeoPoint.builder().coordinates(List.of(106.7, 10.7)).build())
                .maxCapacity(5000)
                .build())
        .status(EventStatus.DRAFT)
        .saleStartAt(SUBMITTED_AT.minusSeconds(86400))
        .saleEndAt(SUBMITTED_AT.plusSeconds(86400))
        .createdAt(SUBMITTED_AT.minusSeconds(172800))
        .updatedAt(SUBMITTED_AT);
  }

  private static EventChangeRequest changeRequest(
      Instant submittedAt, EventChangeRequest.Status status) {
    Map<String, EventChangeRequest.FieldDiff> changes = new LinkedHashMap<>();
    changes.put("venue", new EventChangeRequest.FieldDiff("old", "new"));
    changes.put("name", new EventChangeRequest.FieldDiff("old", "new"));
    return EventChangeRequest.builder()
        .id(new ObjectId())
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .status(status)
        .submittedBy(ORG_ID)
        .submittedAt(submittedAt)
        .reviewedBy(status == EventChangeRequest.Status.PENDING ? null : ADMIN_ID)
        .reviewedAt(
            status == EventChangeRequest.Status.PENDING ? null : submittedAt.plusSeconds(60))
        .reviewNote(status == EventChangeRequest.Status.REJECTED ? "Missing venue details" : null)
        .requestedChanges(changes)
        .build();
  }
}
