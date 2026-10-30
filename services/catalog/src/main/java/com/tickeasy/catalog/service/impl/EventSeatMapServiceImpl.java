package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.SelectEventSeatMapRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.EventSessionMapper;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.service.EventSeatMapService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.SeatMapSnapshotter;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Selects the seat-map template of an event and snapshots it into each session. */
@Service
@RequiredArgsConstructor
public class EventSeatMapServiceImpl implements EventSeatMapService {
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final GuardedEventWriter writer;
  private final EventSessionRepository sessions;
  private final SeatMapSnapshotter snapshotter;
  private final EventSessionMapper mapper;

  @Override
  @Transactional("catalogTransactionManager")
  public List<EventSessionResponse> select(
      UUID organizationId, UUID actorId, UUID eventId, SelectEventSeatMapRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireNeverApproved(event);
    ObjectId templateId = new ObjectId(request.getSeatMapId());
    SeatMap template = snapshotter.requireTemplate(event, templateId);
    List<EventSession> active =
        sessions.findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(event.getId());
    if (active.stream()
        .anyMatch(s -> s.getStatus() != com.tickeasy.common.enums.EventSessionStatus.SCHEDULED)) {
      throw new EventException(ErrorCode.CATALOG_SESSION_STATE_CONFLICT);
    }
    if (templateId.equals(event.getSeatMapTemplateId())) {
      return active.stream().map(mapper::toResponse).toList();
    }

    writer.updateSeatMapTemplate(event, templateId);
    // Lock the template first so every session receives the same configuration.
    snapshotter.lock(templateId);
    Instant now = Instant.now();
    for (EventSession session : active) {
      session.setSeatMapId(snapshotter.snapshot(event, template));
      session.setUpdatedAt(now);
    }
    return sessions.saveAll(active).stream().map(mapper::toResponse).toList();
  }
}
