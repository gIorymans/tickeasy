package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.EventSession;
import java.time.Instant;

/** Session configuration; ObjectIds are serialized as hexadecimal strings. */
public record EventSessionResponse(
    String id,
    String eventId,
    Integer sessionNo,
    Instant startsAt,
    Instant endsAt,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    String seatMapId,
    EventSession.Status status) {
  /** Maps an active session without exposing cancellation or persistence metadata. */
  public static EventSessionResponse from(EventSession session) {
    return new EventSessionResponse(
        session.getId().toHexString(),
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
