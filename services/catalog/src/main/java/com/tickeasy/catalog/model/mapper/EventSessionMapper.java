package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.CreateEventSessionRequest;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventSessionRequest;
import com.tickeasy.catalog.model.entity.EventSession;
import java.time.Instant;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps session documents to API representations and requests to documents. */
@Component
public class EventSessionMapper {

  /** Builds a scheduled session; numbering and the seat snapshot are decided by the service. */
  public EventSession toNewSession(
      UUID eventId,
      int sessionNo,
      ObjectId seatMapId,
      CreateEventSessionRequest request,
      Instant now) {
    return EventSession.builder()
        .id(UUID.randomUUID().toString())
        .eventId(eventId)
        .sessionNo(sessionNo)
        .startsAt(request.getStartsAt())
        .endsAt(request.getEndsAt())
        .checkinOpensAt(request.getCheckinOpensAt())
        .checkinClosesAt(request.getCheckinClosesAt())
        .seatMapId(seatMapId)
        .status(com.tickeasy.common.enums.EventSessionStatus.SCHEDULED)
        .createdAt(now)
        .updatedAt(now)
        .build();
  }

  /** Overwrites only the instants present in the patch. */
  public void applyPatch(EventSession session, PatchEventSessionRequest patch) {
    if (patch.getStartsAt() != null) {
      session.setStartsAt(patch.getStartsAt());
    }
    if (patch.getEndsAt() != null) {
      session.setEndsAt(patch.getEndsAt());
    }
    if (patch.getCheckinOpensAt() != null) {
      session.setCheckinOpensAt(patch.getCheckinOpensAt());
    }
    if (patch.getCheckinClosesAt() != null) {
      session.setCheckinClosesAt(patch.getCheckinClosesAt());
    }
  }

  /** Exposes schedule and seat snapshot without cancellation or persistence metadata. */
  public EventSessionResponse toResponse(EventSession session) {
    return new EventSessionResponse(
        session.getId(),
        session.getEventId().toString(),
        session.getSessionNo(),
        session.getStartsAt(),
        session.getEndsAt(),
        session.getCheckinOpensAt(),
        session.getCheckinClosesAt(),
        session.getSeatMapId() == null ? null : session.getSeatMapId().toHexString(),
        session.getStatus());
  }
}
