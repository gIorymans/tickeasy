package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.cache.PublicEventCache;
import com.tickeasy.catalog.event.payload.EventApprovedPayload;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.CustomZoneInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.GroupDiscountInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.PriceTierInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.RefundPolicyInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.RefundTierInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.SalesPolicyInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.SeatInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.SeatMapZoneInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.SessionInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.TicketClassInfo;
import com.tickeasy.catalog.event.payload.EventApprovedPayload.VenueInfo;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse;
import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse.ApprovalInfoResponse;
import com.tickeasy.catalog.model.dto.event.ApproveSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;
import com.tickeasy.catalog.model.dto.event.RejectSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.TicketTypeResponse;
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
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.outbox.MongoOutboxWriter;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.catalog.service.AdminEventSubmissionService;
import com.tickeasy.catalog.service.FeeResolutionService;
import com.tickeasy.catalog.service.FeeResolutionService.ResolvedFee;
import com.tickeasy.catalog.service.support.AfterCommitExecutor;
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
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Implementation of administrative event approval and review workflows. */
@Service
@RequiredArgsConstructor
@Slf4j
public class AdminEventSubmissionServiceImpl implements AdminEventSubmissionService {

  private static final String EVENT_APPROVED_TYPE = "EVENT_APPROVED";
  private static final String FINANCE_DEFAULTS_KEY = "FINANCE_DEFAULTS";

  private final MongoTemplate mongoTemplate;
  private final EventSessionRepository eventSessionRepository;
  private final SeatMapRepository seatMapRepository;
  private final SeatRepository seatRepository;
  private final PlatformConfigRepository platformConfigRepository;
  private final FeeResolutionService feeResolutionService;
  private final MongoOutboxWriter mongoOutboxWriter;
  private final AfterCommitExecutor afterCommitExecutor;
  private final PublicEventCache publicEventCache;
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

    if (firstApprovedAt == null) {
      ResolvedFee resolved = feeResolutionService.resolveEffectiveFee(event, now);
      feeRateBp = resolved.feeRateBp();
      feeSource = resolved.feeSource();
      firstApprovedAt = now;
      feeLockedAt = now;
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

    Event updated =
        mongoTemplate.findAndModify(
            query, update, FindAndModifyOptions.options().returnNew(true), Event.class);

    if (updated == null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }

    EventApprovedPayload payload =
        buildApprovedPayload(updated, sessions, feeRateBp, feeSource, firstApprovedAt);
    mongoOutboxWriter.enqueue(eventId, EVENT_APPROVED_TYPE, payload);

    afterCommitExecutor.executeAfterCommit(() -> publicEventCache.evictDetail(updated.getSlug()));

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
            event.getSalesPolicy(), event.getSaleStartAt(), event.getSaleEndAt());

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
        event.getRevision());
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
      Instant firstApprovedAt) {
    VenueInfo venueInfo =
        event.getVenue() == null
            ? null
            : new VenueInfo(
                event.getVenue().getName(),
                event.getVenue().getCity() != null ? event.getVenue().getCity().getCode() : null,
                event.getVenue().getMaxCapacity());

    SalesPolicyInfo salesPolicyInfo =
        event.getSalesPolicy() == null
            ? new SalesPolicyInfo(null, false, false)
            : new SalesPolicyInfo(
                event.getSalesPolicy().getMaxTicketsPerAccount(),
                event.getSalesPolicy().isWaitingRoomEnabled(),
                event.getSalesPolicy().isRecipientIdentityRequired());

    RefundPolicyInfo refundPolicyInfo = null;
    if (event.getRefundPolicy() != null) {
      List<RefundTierInfo> tierInfos =
          event.getRefundPolicy().getTiers() == null
              ? List.of()
              : event.getRefundPolicy().getTiers().stream()
                  .map(
                      tier ->
                          new RefundTierInfo(
                              tier.getMinHoursBeforeSession() != null
                                  ? tier.getMinHoursBeforeSession()
                                  : 0,
                              tier.getRefundRateBp() != null ? tier.getRefundRateBp() : 0))
                  .toList();
      refundPolicyInfo =
          new RefundPolicyInfo(
              event.getRefundPolicy().getType(),
              parseVersionNumber(event.getRefundPolicy().getVersion()),
              event.getRefundPolicy().getConfigVersion(),
              tierInfos);
    }

    List<CustomZoneInfo> customZoneInfos =
        event.getCustomZones() == null
            ? List.of()
            : event.getCustomZones().stream()
                .map(
                    zone ->
                        new CustomZoneInfo(
                            zone.getId(), zone.getName(), zone.getColor(), zone.getCapacity()))
                .toList();

    List<TicketClassInfo> ticketClassInfos = mapTicketClassInfos(event.getTicketClasses());
    List<SessionInfo> sessionInfos = mapSessionInfos(sessions);

    return new EventApprovedPayload(
        event.getId(),
        event.getOrgId(),
        event.getSlug(),
        event.getName(),
        venueInfo,
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        feeRateBp,
        feeSource,
        firstApprovedAt,
        salesPolicyInfo,
        refundPolicyInfo,
        customZoneInfos,
        ticketClassInfos,
        sessionInfos);
  }

  private List<TicketClassInfo> mapTicketClassInfos(List<Event.TicketClass> ticketClasses) {
    if (ticketClasses == null) {
      return List.of();
    }
    return ticketClasses.stream()
        .map(
            ticket -> {
              String nameText = null;
              if (ticket.getName() != null) {
                nameText =
                    ticket.getName().getVi() != null
                        ? ticket.getName().getVi()
                        : ticket.getName().getEn();
              }

              List<PriceTierInfo> priceTierInfos =
                  ticket.getPriceTiers() == null
                      ? List.of()
                      : ticket.getPriceTiers().stream()
                          .map(
                              tier ->
                                  new PriceTierInfo(
                                      tier.getId() != null ? tier.getId().toHexString() : null,
                                      tier.getType(),
                                      tier.getPrice(),
                                      tier.getStartsAt(),
                                      tier.getEndsAt(),
                                      tier.getQuantity()))
                          .toList();

              List<GroupDiscountInfo> discountInfos =
                  ticket.getGroupDiscounts() == null
                      ? List.of()
                      : ticket.getGroupDiscounts().stream()
                          .map(
                              discount -> {
                                Integer discountVal =
                                    discount.getDiscountType() == DiscountType.PERCENTAGE
                                        ? discount.getDiscountRateBp()
                                        : (discount.getDiscountAmount() != null
                                            ? discount.getDiscountAmount().intValue()
                                            : null);
                                return new GroupDiscountInfo(
                                    discount.getId() != null
                                        ? discount.getId().toHexString()
                                        : null,
                                    new Category.LocalizedString(
                                        "Group Discount", "Group Discount"),
                                    discount.getMinQuantity(),
                                    discount.getDiscountType(),
                                    discountVal);
                              })
                          .toList();

              return new TicketClassInfo(
                  ticket.getId() != null ? ticket.getId().toHexString() : null,
                  nameText,
                  ticket.getPrice(),
                  ticket.getTotalQuantity(),
                  ticket.getSeatType(),
                  ticket.getZones() != null ? ticket.getZones() : List.of(),
                  ticket.getMaxPerOrder(),
                  ticket.getSaleStartAt(),
                  ticket.getSaleEndAt(),
                  priceTierInfos,
                  discountInfos);
            })
        .toList();
  }

  private List<SessionInfo> mapSessionInfos(List<EventSession> sessions) {
    if (sessions == null) {
      return List.of();
    }
    List<SessionInfo> sessionInfos = new ArrayList<>();
    for (EventSession session : sessions) {
      List<SeatMapZoneInfo> zoneInfos = List.of();
      List<SeatInfo> seatInfos = List.of();

      if (session.getSeatMapId() != null) {
        Optional<SeatMap> seatMapOpt = seatMapRepository.findById(session.getSeatMapId());
        if (seatMapOpt.isPresent()) {
          SeatMap seatMap = seatMapOpt.get();
          if (seatMap.getZones() != null) {
            zoneInfos =
                seatMap.getZones().stream()
                    .map(
                        zone ->
                            new SeatMapZoneInfo(
                                zone.getId(),
                                zone.getName(),
                                zone.getType() != null ? zone.getType().name() : null,
                                zone.getCapacity()))
                    .toList();
          }

          List<Seat> seats = seatRepository.findBySeatMapId(session.getSeatMapId());
          if (seats != null) {
            seatInfos =
                seats.stream()
                    .map(
                        seat -> {
                          String seatId =
                              seat.getLabel() != null && !seat.getLabel().isBlank()
                                  ? seat.getLabel()
                                  : (seat.getId() != null ? seat.getId().toHexString() : "");
                          return new SeatInfo(
                              seatId, seat.getZoneId(), seat.getRow(), seat.getCol(), "AVAILABLE");
                        })
                    .toList();
          }
        }
      }

      sessionInfos.add(
          new SessionInfo(
              session.getId() != null ? session.getId().toHexString() : null,
              session.getSessionNo(),
              session.getStartsAt(),
              session.getEndsAt(),
              session.getCheckinOpensAt(),
              session.getCheckinClosesAt(),
              session.getSeatMapId() != null ? session.getSeatMapId().toHexString() : null,
              zoneInfos,
              seatInfos));
    }
    return sessionInfos;
  }

  private Integer parseVersionNumber(String version) {
    if (version == null) {
      return null;
    }
    try {
      String digits = version.replaceAll("\\D+", "");
      return digits.isEmpty() ? null : Integer.parseInt(digits);
    } catch (NumberFormatException exception) {
      return null;
    }
  }
}
