package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.EventApprovedPayload;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse.ApprovalInfoResponse;
import com.tickeasy.catalog.model.dto.event.ApproveSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.RejectSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Event.ApprovalInfo;
import com.tickeasy.catalog.model.entity.Event.ApprovalStatus;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.EventSessionMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.RefundPolicyMapper;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.model.mapper.SeatMapMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.catalog.search.EventSearchSyncRequestedEvent;
import com.tickeasy.catalog.service.AdminEventSubmissionService;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.FeeResolutionService.ResolvedFee;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
import com.tickeasy.catalog.service.support.PlatformTicketLimit;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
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

@Service
@RequiredArgsConstructor
@Slf4j
public class AdminEventSubmissionServiceImpl implements AdminEventSubmissionService {

  private static final String EVENT_APPROVED_TYPE = "EVENT_APPROVED";
  private static final String CURRENCY_VND = "VND";
  private static final String FIRST_REFUND_POLICY_VERSION = "refund-policy-v1";
  private static final String FINANCE_DEFAULTS_KEY = "FINANCE_DEFAULTS";
  private static final SeatMapMapper SEAT_MAP_MAPPER = new SeatMapMapper();

  private final MongoTemplate mongoTemplate;
  private final EventSessionRepository eventSessionRepository;
  private final SeatMapRepository seatMapRepository;
  private final SeatRepository seatRepository;
  private final PlatformConfigRepository platformConfigRepository;
  private final FeeResolutionService feeResolutionService;
  private final MongoOutboxWriter mongoOutboxWriter;
  private final AfterCommitExecutor afterCommitExecutor;
  private final PublicEventCache publicEventCache;
  private final ApplicationEventPublisher eventPublisher;
  private final LocalizedTextMapper localizedTextMapper;
  private final SalesPolicyMapper salesPolicyMapper;
  private final RefundPolicyMapper refundPolicyMapper;
  private final TicketTypeMapper ticketTypeMapper;
  private final EventSessionMapper eventSessionMapper;

  @Override
  public AdminEventSubmissionDetailResponse getDetail(UUID eventId) {
    Event event = findEventById(eventId);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    List<EventSession> sessions =
        eventSessionRepository.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
            eventId);

    PlatformConfig platformConfig =
        platformConfigRepository.findByKey(FINANCE_DEFAULTS_KEY).orElse(null);

    ResolvedFee resolvedFee = feeResolutionService.resolveEffectiveFee(event, Instant.now());

    return mapToDetailResponse(event, sessions, platformConfig, resolvedFee);
  }

  @Override
  public EventSubmissionResponse claim(UUID adminId, UUID eventId) {
    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("status")
                .is(EventStatus.PENDING_APPROVAL)
                .and("approval.status")
                .is(ApprovalStatus.PENDING));

    Update update =
        new Update()
            .set("approval.status", ApprovalStatus.IN_REVIEW)
            .set("approval.assignedAdminId", adminId)
            .set("approval.claimedAt", now)
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated != null) {
      return toSubmissionResponse(updated);
    }

    Event existing = findEventById(eventId);
    if (existing == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    if (existing.getStatus() != EventStatus.PENDING_APPROVAL || existing.getApproval() == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
    }

    if (existing.getApproval().getStatus() == ApprovalStatus.IN_REVIEW) {
      throw new EventException(ErrorCode.CATALOG_SUBMISSION_ALREADY_CLAIMED);
    }

    throw new EventException(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
  }

  @Override
  public EventSubmissionResponse release(UUID adminId, UUID eventId) {
    Event event = findEventById(eventId);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    validateAssignedReviewer(event, adminId);

    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("status")
                .is(EventStatus.PENDING_APPROVAL)
                .and("approval.status")
                .is(ApprovalStatus.IN_REVIEW)
                .and("approval.assignedAdminId")
                .is(adminId));

    Update update =
        new Update()
            .set("approval.status", ApprovalStatus.PENDING)
            .set("approval.assignedAdminId", null)
            .set("approval.claimedAt", null)
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    return toSubmissionResponse(updated);
  }

  @Override
  @Transactional
  public EventSubmissionResponse approve(
      UUID adminId, UUID eventId, ApproveSubmissionRequest request) {
    Event event = findEventById(eventId);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    validateAssignedReviewer(event, adminId);

    List<EventSession> sessions =
        eventSessionRepository.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(
            eventId);
    if (sessions == null || sessions.isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SESSIONS_REQUIRED);
    }

    if (event.getTicketClasses() == null || event.getTicketClasses().isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_EVENT_TICKET_TYPES_REQUIRED);
    }

    Instant now = Instant.now();
    Integer feeRateBp = event.getFeeRateBp();
    FeeSource feeSource = event.getFeeSource();
    Instant firstApprovedAt = event.getFirstApprovedAt();
    Instant feeLockedAt = event.getFeeLockedAt();
    boolean firstApproval = firstApprovedAt == null;
    PlatformConfig financeConfig = null;

    if (firstApproval) {
      ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, now);
      feeRateBp = resolved.feeRateBp();
      feeSource = resolved.feeSource();
      firstApprovedAt = now;
      feeLockedAt = now;
      if (event.getRefundPolicy() != null) {
        financeConfig = requireFinanceConfig();
        requireRefundRatesWithinCeiling(
            event.getRefundPolicy(), financeConfig.getBuyerCancellationMaxRefundRateBp());
      }
    }

    String reviewNote =
        (request != null && request.getReviewNote() != null)
            ? request.getReviewNote().trim()
            : null;

    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("status")
                .is(EventStatus.PENDING_APPROVAL)
                .and("approval.status")
                .is(ApprovalStatus.IN_REVIEW)
                .and("approval.assignedAdminId")
                .is(adminId));

    Update update =
        new Update()
            .set("status", EventStatus.APPROVED)
            .set("approval.status", ApprovalStatus.APPROVED)
            .set("approval.reviewedBy", adminId)
            .set("approval.reviewedAt", now)
            .set("approval.reviewNote", reviewNote)
            .set("feeRateBp", feeRateBp)
            .set("feeSource", feeSource)
            .set("firstApprovedAt", firstApprovedAt)
            .set("feeLockedAt", feeLockedAt)
            .set("updatedAt", now)
            .inc("revision", 1L);
    if (firstApproval && financeConfig != null) {
      update.set("refundPolicy.configVersion", financeConfig.getRefundPolicyConfigVersion());
    }
    if (event.getRefundPolicy() != null && event.getRefundPolicy().getVersion() == null) {
      update.set("refundPolicy.version", FIRST_REFUND_POLICY_VERSION);
    }

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    EventApprovedPayload payload =
        buildApprovedPayload(updated, sessions, feeRateBp, feeSource, now);
    mongoOutboxWriter.enqueue(eventId, EVENT_APPROVED_TYPE, payload);

    afterCommitExecutor.executeAfterCommit(
        () -> {
          publicEventCache.evictDetail(updated.getSlug());
          eventPublisher.publishEvent(new EventSearchSyncRequestedEvent(updated.getId()));
        });

    return toSubmissionResponse(updated);
  }

  @Override
  public EventSubmissionResponse reject(
      UUID adminId, UUID eventId, RejectSubmissionRequest request) {
    if (request == null || request.getReason() == null || request.getReason().trim().isEmpty()) {
      throw new EventException(ErrorCode.CATALOG_REJECTION_REASON_REQUIRED);
    }

    Event event = findEventById(eventId);
    if (event == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }

    validateAssignedReviewer(event, adminId);

    Instant now = Instant.now();
    Query query =
        Query.query(
            Criteria.where("_id")
                .is(eventId)
                .and("deletedAt")
                .is(null)
                .and("revision")
                .is(event.getRevision())
                .and("status")
                .is(EventStatus.PENDING_APPROVAL)
                .and("approval.status")
                .is(ApprovalStatus.IN_REVIEW)
                .and("approval.assignedAdminId")
                .is(adminId));

    Update update =
        new Update()
            .set("status", EventStatus.REJECTED)
            .set("approval.status", ApprovalStatus.REJECTED)
            .set("approval.reviewedBy", adminId)
            .set("approval.reviewedAt", now)
            .set("approval.reviewNote", request.getReason().trim())
            .set("updatedAt", now)
            .inc("revision", 1L);

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    return toSubmissionResponse(updated);
  }

  private Event findEventById(UUID eventId) {
    return mongoTemplate.findOne(
        Query.query(Criteria.where("_id").is(eventId).and("deletedAt").is(null)), Event.class);
  }

  private void validateAssignedReviewer(Event event, UUID adminId) {
    if (event.getStatus() != EventStatus.PENDING_APPROVAL || event.getApproval() == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_SUBMISSION_NOT_PENDING);
    }

    ApprovalInfo approval = event.getApproval();
    if (approval.getStatus() != ApprovalStatus.IN_REVIEW
        || !adminId.equals(approval.getAssignedAdminId())) {
      throw new EventException(ErrorCode.CATALOG_SUBMISSION_NOT_ASSIGNED_TO_YOU);
    }
  }

  private PlatformConfig requireFinanceConfig() {
    PlatformConfig config = platformConfigRepository.findByKey(FINANCE_DEFAULTS_KEY).orElse(null);
    if (config == null
        || config.getBuyerCancellationMaxRefundRateBp() == null
        || config.getRefundPolicyConfigVersion() == null) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }
    return config;
  }

  private void requireRefundRatesWithinCeiling(Event.RefundPolicy policy, int ceiling) {
    if (policy.getTiers() == null) {
      return;
    }
    for (Event.RefundTier tier : policy.getTiers()) {
      if (tier.getRefundRateBp() != null && tier.getRefundRateBp() > ceiling) {
        throw new EventException(ErrorCode.CATALOG_REFUND_POLICY_RATE_INVALID);
      }
    }
  }

  private EventSubmissionResponse toSubmissionResponse(Event event) {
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

  private AdminEventSubmissionDetailResponse mapToDetailResponse(
      Event event,
      List<EventSession> sessions,
      PlatformConfig platformConfig,
      ResolvedFee resolvedFee) {
    EventResponse.Venue venueResponse = mapVenueResponse(event.getVenue());

    List<EventResponse.Faq> faqResponses =
        event.getFaqs() == null
            ? List.of()
            : event.getFaqs().stream()
                .map(
                    faq ->
                        new EventResponse.Faq(
                            localizedTextMapper.toResponse(faq.getQuestion()),
                            localizedTextMapper.toResponse(faq.getAnswer())))
                .toList();

    List<EventResponse.CustomZone> customZoneResponses =
        event.getCustomZones() == null
            ? List.of()
            : event.getCustomZones().stream()
                .map(
                    zone ->
                        new EventResponse.CustomZone(
                            zone.getId(), zone.getName(), zone.getColor(), zone.getCapacity()))
                .toList();

    List<TicketTypeResponse> ticketResponses =
        event.getTicketClasses() == null
            ? List.of()
            : event.getTicketClasses().stream().map(ticketTypeMapper::toResponse).toList();

    List<EventSessionResponse> sessionResponses =
        sessions == null
            ? List.of()
            : sessions.stream().map(eventSessionMapper::toResponse).toList();

    SalesPolicyResponse salesPolicyResponse =
        salesPolicyMapper.toResponse(
            event.getSalesPolicy(),
            event.getSaleStartAt(),
            event.getSaleEndAt(),
            PlatformTicketLimit.current(platformConfigRepository));

    RefundPolicyResponse refundPolicyResponse =
        refundPolicyMapper.toResponse(
            event.getRefundPolicy(),
            platformConfig != null ? platformConfig.getRefundPolicyConfigVersion() : null,
            platformConfig != null ? platformConfig.getBuyerCancellationMaxRefundRateBp() : null);

    ApprovalInfo approval = event.getApproval();
    ApprovalInfoResponse approvalResponse =
        approval == null
            ? null
            : new ApprovalInfoResponse(
                approval.getStatus(),
                approval.getSubmittedBy(),
                approval.getSubmittedAt(),
                approval.getAssignedAdminId(),
                approval.getClaimedAt(),
                approval.getReviewedBy(),
                approval.getReviewedAt(),
                approval.getReviewNote());

    return new AdminEventSubmissionDetailResponse(
        event.getId().toString(),
        event.getOrgId(),
        event.getSlug(),
        localizedTextMapper.toResponse(event.getName()),
        venueResponse,
        localizedTextMapper.toResponse(event.getDescription()),
        event.getBannerUrl(),
        localizedTextMapper.toResponse(event.getRules()),
        faqResponses,
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        event.getStatus(),
        approvalResponse,
        salesPolicyResponse,
        refundPolicyResponse,
        customZoneResponses,
        ticketResponses,
        sessionResponses,
        resolvedFee.feeRateBp(),
        resolvedFee.feeSource(),
        event.getFeeLockedAt(),
        event.getRevision(),
        categoryName(event),
        seatMapSummaries(sessions));
  }

  private LocalizedText categoryName(Event event) {
    if (event.getCategoryId() == null) {
      return null;
    }
    Category category = mongoTemplate.findById(event.getCategoryId(), Category.class);
    if (category == null || category.getName() == null) {
      return null;
    }
    return new LocalizedText(category.getName().getVi(), category.getName().getEn());
  }

  /** Seat maps the sessions use, with their seats, as the organizer configured them. */
  private List<SeatMapResponse> seatMapSummaries(List<EventSession> sessions) {
    if (sessions == null) {
      return List.of();
    }
    return sessions.stream()
        .map(EventSession::getSeatMapId)
        .filter(java.util.Objects::nonNull)
        .distinct()
        .map(seatMapRepository::findById)
        .flatMap(Optional::stream)
        .map(map -> SEAT_MAP_MAPPER.toResponse(map, seatRepository.findBySeatMapId(map.getId())))
        .toList();
  }

  private EventResponse.Venue mapVenueResponse(Event.Venue venue) {
    if (venue == null) {
      return null;
    }
    Event.City city = venue.getCity();
    Event.GeoPoint location = venue.getLocation();
    return new EventResponse.Venue(
        localizedTextMapper.toResponse(venue.getName()),
        city == null
            ? null
            : new EventResponse.City(
                city.getCode(), localizedTextMapper.toResponse(city.getName())),
        localizedTextMapper.toResponse(venue.getAddress()),
        location == null
            ? null
            : new EventResponse.Location(location.getType(), location.getCoordinates()),
        venue.getMaxCapacity());
  }

  private EventApprovedPayload buildApprovedPayload(
      Event event,
      List<EventSession> sessions,
      Integer feeRateBp,
      FeeSource feeSource,
      Instant approvedAt) {
    Event.Venue venue = event.getVenue();
    Event.SalesPolicy salesPolicy = event.getSalesPolicy();
    // An event without its own limit is published with the platform limit in force at approval.
    int platformLimit = PlatformTicketLimit.current(platformConfigRepository);
    return new EventApprovedPayload(
        event.getId().toString(),
        event.getOrgId().toString(),
        event.getCategoryId() != null ? event.getCategoryId().toHexString() : null,
        event.getSlug(),
        toText(event.getName()),
        event.getStatus(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        approvedAt,
        event.getRevision(),
        feeRateBp,
        feeSource,
        CURRENCY_VND,
        event.isSalePaused(),
        venue != null ? toText(venue.getName()) : null,
        venue != null ? toText(venue.getAddress()) : null,
        venue != null ? toLocation(venue.getLocation()) : null,
        venue != null && venue.getCity() != null ? toText(venue.getCity().getName()) : null,
        salesPolicy == null
            ? new EventApprovedPayload.SalesPolicy(platformLimit, false, false)
            : new EventApprovedPayload.SalesPolicy(
                salesPolicy.getMaxTicketsPerAccount() != null
                    ? salesPolicy.getMaxTicketsPerAccount()
                    : platformLimit,
                salesPolicy.isWaitingRoomEnabled(),
                salesPolicy.isRecipientIdentityRequired()),
        toRefundPolicy(event.getRefundPolicy()),
        toTicketTypes(event),
        toSessions(event, sessions));
  }

  private static EventApprovedPayload.LocalizedText toText(Category.LocalizedString text) {
    LocalizedText filled = LocalizedTextMapper.withFallback(text);
    return filled == null ? null : new EventApprovedPayload.LocalizedText(filled.vi(), filled.en());
  }

  private static EventApprovedPayload.VenueLocation toLocation(Event.GeoPoint point) {
    if (point == null || point.getCoordinates() == null || point.getCoordinates().size() < 2) {
      return null;
    }
    return new EventApprovedPayload.VenueLocation(
        point.getCoordinates().get(1), point.getCoordinates().get(0));
  }

  private static EventApprovedPayload.RefundPolicy toRefundPolicy(Event.RefundPolicy policy) {
    if (policy == null) {
      return null;
    }
    List<EventApprovedPayload.RefundTier> tiers =
        policy.getTiers() == null
            ? List.of()
            : policy.getTiers().stream()
                .map(
                    tier ->
                        new EventApprovedPayload.RefundTier(
                            tier.getMinHoursBeforeSession() != null
                                ? tier.getMinHoursBeforeSession()
                                : 0,
                            tier.getRefundRateBp() != null ? tier.getRefundRateBp() : 0))
                .toList();
    return new EventApprovedPayload.RefundPolicy(
        policy.getType(), policy.getVersion(), policy.getConfigVersion(), tiers);
  }

  private static List<EventApprovedPayload.TicketType> toTicketTypes(Event event) {
    if (event.getTicketClasses() == null) {
      return List.of();
    }
    return event.getTicketClasses().stream().map(ticket -> toTicketType(ticket, event)).toList();
  }

  private static EventApprovedPayload.TicketType toTicketType(
      Event.TicketClass ticket, Event event) {
    List<EventApprovedPayload.PriceTier> priceTiers =
        ticket.getPriceTiers() == null
            ? List.of()
            : ticket.getPriceTiers().stream()
                .map(
                    tier ->
                        new EventApprovedPayload.PriceTier(
                            tier.getId().toHexString(),
                            tier.getType(),
                            tier.getPrice(),
                            tier.getStartsAt(),
                            tier.getEndsAt(),
                            tier.getQuantity()))
                .toList();
    List<EventApprovedPayload.GroupDiscount> groupDiscounts =
        ticket.getGroupDiscounts() == null
            ? List.of()
            : ticket.getGroupDiscounts().stream()
                .map(
                    discount -> {
                      boolean percentage = discount.getDiscountType() == DiscountType.PERCENTAGE;
                      return new EventApprovedPayload.GroupDiscount(
                          discount.getId().toHexString(),
                          discount.getMinQuantity(),
                          discount.getDiscountType(),
                          percentage ? discount.getDiscountRateBp() : null,
                          percentage ? null : discount.getDiscountAmount());
                    })
                .toList();
    return new EventApprovedPayload.TicketType(
        ticket.getId(),
        toText(ticket.getName()),
        ticket.getSeatType(),
        ticket.getPrice(),
        ticket.getTotalQuantity(),
        ticket.getMaxPerOrder(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        ticket.getZones() != null ? ticket.getZones() : List.of(),
        priceTiers,
        groupDiscounts);
  }

  private List<EventApprovedPayload.Session> toSessions(Event event, List<EventSession> sessions) {
    if (sessions == null) {
      return List.of();
    }
    List<EventApprovedPayload.Session> result = new ArrayList<>();
    for (EventSession session : sessions) {
      List<EventApprovedPayload.Zone> zones = List.of();
      List<EventApprovedPayload.Seat> seats = List.of();
      Optional<SeatMap> seatMap =
          session.getSeatMapId() == null
              ? Optional.empty()
              : seatMapRepository.findById(session.getSeatMapId());
      if (seatMap.isPresent()) {
        zones = toSeatMapZones(seatMap.get());
        seats = toSeats(seatRepository.findBySeatMapId(session.getSeatMapId()));
      } else if (event.getCustomZones() != null) {
        zones =
            event.getCustomZones().stream()
                .map(
                    zone ->
                        new EventApprovedPayload.Zone(
                            zone.getId(),
                            zone.getName(),
                            zone.getColor(),
                            SeatMap.Zone.Type.GA.name(),
                            zone.getCapacity()))
                .toList();
      }
      result.add(
          new EventApprovedPayload.Session(
              session.getId(),
              session.getSessionNo(),
              session.getStartsAt(),
              session.getEndsAt(),
              session.getCheckinOpensAt(),
              session.getCheckinClosesAt(),
              session.getStatus(),
              session.getSeatMapId() != null ? session.getSeatMapId().toHexString() : null,
              zones,
              seats));
    }
    return result;
  }

  private static List<EventApprovedPayload.Zone> toSeatMapZones(SeatMap seatMap) {
    if (seatMap.getZones() == null) {
      return List.of();
    }
    return seatMap.getZones().stream()
        .map(
            zone ->
                new EventApprovedPayload.Zone(
                    zone.getId(),
                    zone.getName(),
                    zone.getColor(),
                    zone.getType() != null ? zone.getType().name() : SeatMap.Zone.Type.GA.name(),
                    zone.getCapacity()))
        .toList();
  }

  private static List<EventApprovedPayload.Seat> toSeats(List<Seat> seats) {
    if (seats == null) {
      return List.of();
    }
    return seats.stream()
        .map(
            seat ->
                new EventApprovedPayload.Seat(
                    seat.getId().toHexString(),
                    seat.getZoneId(),
                    seat.getRow(),
                    seat.getCol(),
                    seat.getLabel() != null && !seat.getLabel().isBlank()
                        ? seat.getLabel()
                        : seat.getId().toHexString(),
                    seat.getX(),
                    seat.getY()))
        .toList();
  }
}
