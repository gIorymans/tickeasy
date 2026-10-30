package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventSessionStatus;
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
    EventSessionStatus status) {}
