package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateEventSessionRequest;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventSessionRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.EventSessionMapper;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.EventSessionService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.SeatMapSnapshotter;
import com.tickeasy.catalog.service.support.SessionScheduleValidator;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Session commands; each write also bumps the parent event revision in the same transaction. */
@Service
@RequiredArgsConstructor
public class EventSessionServiceImpl implements EventSessionService {
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final GuardedEventWriter writer;
  private final EventSessionRepository sessions;
  private final SessionScheduleValidator schedule;
  private final SeatMapSnapshotter snapshotter;
  private final EventSessionMapper mapper;

  @Override
  public List<EventSessionResponse> list(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    return sessions
        .findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId())
        .stream()
        .map(mapper::toResponse)
        .toList();
  }

  @Override
  @Transactional("catalogTransactionManager")
  public EventSessionResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateEventSessionRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    int sessionNo =
        sessions
            .findFirstByEventIdOrderBySessionNoDesc(event.getId())
            .map(last -> last.getSessionNo() + 1)
            .orElse(1);
    EventSession session =
        mapper.toNewSession(event.getId(), sessionNo, null, request, Instant.now());
    schedule.validate(session);

    writer.touch(event);
    if (event.getSeatMapTemplateId() != null) {
      SeatMap template = snapshotter.requireTemplate(event, event.getSeatMapTemplateId());
      ObjectId snapshotId = snapshotter.snapshot(event, template);
      session.setSeatMapId(snapshotId);
    }
    return mapper.toResponse(sessions.insert(session));
  }

  @Override
  @Transactional("catalogTransactionManager")
  public EventSessionResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String sessionId,
      PatchEventSessionRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    EventSession session = scheduledSession(event, sessionId);
    mapper.applyPatch(session, request);
    schedule.validate(session);

    writer.touch(event);
    session.setUpdatedAt(Instant.now());
    return mapper.toResponse(sessions.save(session));
  }

  @Override
  @Transactional("catalogTransactionManager")
  public void delete(UUID organizationId, UUID actorId, UUID eventId, String sessionId) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    EventSession session = scheduledSession(event, sessionId);

    writer.touch(event);
    Instant now = Instant.now();
    session.setDeletedAt(now);
    session.setUpdatedAt(now);
    sessions.save(session);
  }

  private EventSession scheduledSession(Event event, String sessionId) {
    EventSession session =
        sessions
            .findByIdAndEventIdAndDeletedAtIsNull(
                UUID.fromString(sessionId).toString(), event.getId())
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SESSION_NOT_FOUND));
    if (session.getStatus() != EventSessionStatus.SCHEDULED) {
      throw new EventException(ErrorCode.CATALOG_SESSION_STATE_CONFLICT);
    }
    return session;
  }
}
