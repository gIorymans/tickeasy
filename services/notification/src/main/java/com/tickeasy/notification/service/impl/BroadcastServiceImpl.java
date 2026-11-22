package com.tickeasy.notification.service.impl;

import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.notification.event.producer.NotificationEventProducer;
import com.tickeasy.notification.grpc.OrganizationAccessAdapter;
import com.tickeasy.notification.grpc.OrganizationAccessAdapter.Access;
import com.tickeasy.notification.model.dto.BroadcastAudienceResponse;
import com.tickeasy.notification.model.dto.BroadcastResponse;
import com.tickeasy.notification.model.dto.CreateBroadcastRequest;
import com.tickeasy.notification.model.dto.ListBroadcastsRequest;
import com.tickeasy.notification.model.dto.event.BroadcastRequestedPayload;
import com.tickeasy.notification.model.entity.BroadcastCampaign;
import com.tickeasy.notification.model.entity.NotificationTemplate;
import com.tickeasy.notification.model.entity.OrderRecipient;
import com.tickeasy.notification.repository.BroadcastCampaignRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository;
import com.tickeasy.notification.repository.OrderRecipientRepository.SessionCount;
import com.tickeasy.notification.service.BroadcastService;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class BroadcastServiceImpl implements BroadcastService {

  private static final Duration MIN_SCHEDULE_LEAD = Duration.ofMinutes(1);
  private static final Duration MAX_SCHEDULE_LEAD = Duration.ofDays(365);

  private final OrganizationAccessAdapter organizationAccessAdapter;
  private final BroadcastCampaignRepository campaignRepository;
  private final OrderRecipientRepository orderRecipientRepository;
  private final NotificationEventProducer eventProducer;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<BroadcastResponse> list(
      UUID organizationId, UUID actorId, UUID eventId, ListBroadcastsRequest request) {
    requireAccess(organizationId, actorId, eventId);
    PageRequest pageable = PageRequest.of(request.getPage(), request.getSize());
    Page<BroadcastCampaign> page =
        campaignRepository.findByOrgIdAndEventIdOrderByCreatedAtDesc(
            organizationId, eventId, pageable);
    List<BroadcastResponse> content =
        page.getContent().stream().map(BroadcastResponse::from).toList();
    return PageResponse.of(content, request.getPage(), request.getSize(), page.getTotalElements());
  }

  @Override
  @Transactional(readOnly = true)
  public BroadcastAudienceResponse audience(
      UUID organizationId, UUID actorId, UUID eventId, NotificationTemplate.Channel channel) {
    requireAccess(organizationId, actorId, eventId);
    long total = countTotal(organizationId, eventId, channel);
    List<SessionCount> sessions = countBySession(organizationId, eventId, channel);

    List<BroadcastAudienceResponse.Row> rows = new ArrayList<>();
    rows.add(new BroadcastAudienceResponse.Row(null, total));
    for (SessionCount session : sessions) {
      rows.add(new BroadcastAudienceResponse.Row(session.getSessionId(), session.getCount()));
    }
    return new BroadcastAudienceResponse(channel.name(), rows);
  }

  @Override
  @Transactional
  public BroadcastResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateBroadcastRequest request) {
    requireAccess(organizationId, actorId, eventId);
    Instant now = Instant.now();
    validateSchedule(request.scheduledAt(), now);
    NotificationTemplate.Channel channel = NotificationTemplate.Channel.valueOf(request.channel());
    UUID sessionId = request.sessionId() == null ? null : UUID.fromString(request.sessionId());

    long recipients;
    if (sessionId == null) {
      recipients = countTotal(organizationId, eventId, channel);
    } else {
      boolean known =
          orderRecipientRepository.existsByOrgIdAndEventIdAndSessionIdAndStatus(
              organizationId, eventId, sessionId, OrderRecipient.STATUS_PAID);
      if (!known) {
        throw new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_SESSION_NOT_FOUND);
      }
      recipients = countSession(organizationId, eventId, sessionId, channel);
    }
    if (recipients == 0) {
      throw new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_NO_RECIPIENTS);
    }

    boolean scheduled = request.scheduledAt() != null;
    String title = request.title().trim();
    BroadcastCampaign campaign =
        BroadcastCampaign.builder()
            .orgId(organizationId)
            .eventId(eventId)
            .sessionId(sessionId)
            .createdBy(actorId)
            .channel(channel)
            .title(title)
            .subject(channel == NotificationTemplate.Channel.EMAIL ? title : null)
            .content(request.content())
            .status(
                scheduled
                    ? BroadcastCampaign.Status.SCHEDULED
                    : BroadcastCampaign.Status.PROCESSING)
            .recipientCount((int) recipients)
            .sentCount(0)
            .failedCount(0)
            .scheduledAt(request.scheduledAt())
            .startedAt(scheduled ? null : now)
            .build();
    BroadcastCampaign saved = campaignRepository.save(campaign);
    if (!scheduled) {
      eventProducer.publishBroadcastRequested(new BroadcastRequestedPayload(saved.getId()));
    }
    return BroadcastResponse.from(saved);
  }

  @Override
  @Transactional
  public BroadcastResponse cancel(
      UUID organizationId, UUID actorId, UUID eventId, UUID broadcastId) {
    requireAccess(organizationId, actorId, eventId);
    campaignRepository
        .findByIdAndOrgIdAndEventId(broadcastId, organizationId, eventId)
        .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_NOT_FOUND));
    int updated = campaignRepository.cancelScheduled(broadcastId, Instant.now());
    if (updated == 0) {
      throw new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_ALREADY_STARTED);
    }
    BroadcastCampaign cancelled =
        campaignRepository
            .findById(broadcastId)
            .orElseThrow(() -> new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_NOT_FOUND));
    return BroadcastResponse.from(cancelled);
  }

  @Override
  @Transactional
  public boolean startDue(UUID campaignId) {
    int claimed = campaignRepository.claimDue(campaignId, Instant.now());
    if (claimed == 0) {
      return false;
    }
    eventProducer.publishBroadcastRequested(new BroadcastRequestedPayload(campaignId));
    return true;
  }

  /** Current Identity state decides: a manager of the organization with access to this event. */
  private void requireAccess(UUID organizationId, UUID actorId, UUID eventId) {
    Access access = organizationAccessAdapter.resolve(organizationId, actorId);
    if (!access.canBroadcast() || !access.canAccessEvent(eventId)) {
      throw new ForbiddenException();
    }
  }

  private void validateSchedule(Instant scheduledAt, Instant now) {
    if (scheduledAt == null) {
      return;
    }
    boolean tooSoon = scheduledAt.isBefore(now.plus(MIN_SCHEDULE_LEAD));
    boolean tooFar = scheduledAt.isAfter(now.plus(MAX_SCHEDULE_LEAD));
    if (tooSoon || tooFar) {
      throw new BusinessException(ErrorCode.NOTIFICATION_BROADCAST_SCHEDULE_INVALID);
    }
  }

  private long countTotal(UUID organizationId, UUID eventId, NotificationTemplate.Channel channel) {
    if (channel == NotificationTemplate.Channel.SMS) {
      return orderRecipientRepository.countSmsTotal(organizationId, eventId);
    }
    return orderRecipientRepository.countEmailTotal(organizationId, eventId);
  }

  private List<SessionCount> countBySession(
      UUID organizationId, UUID eventId, NotificationTemplate.Channel channel) {
    if (channel == NotificationTemplate.Channel.SMS) {
      return orderRecipientRepository.countSmsBySession(organizationId, eventId);
    }
    return orderRecipientRepository.countEmailBySession(organizationId, eventId);
  }

  private long countSession(
      UUID organizationId, UUID eventId, UUID sessionId, NotificationTemplate.Channel channel) {
    Map<UUID, Long> bySession =
        countBySession(organizationId, eventId, channel).stream()
            .collect(Collectors.toMap(SessionCount::getSessionId, SessionCount::getCount));
    return bySession.getOrDefault(sessionId, 0L);
  }
}
