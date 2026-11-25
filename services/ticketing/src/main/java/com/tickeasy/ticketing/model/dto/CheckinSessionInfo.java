package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.UUID;

/** Catalog summary of one session of an event for check-in staff selection. */
public record CheckinSessionInfo(
    UUID sessionId,
    int sessionNo,
    Instant startsAt,
    Instant endsAt,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    String status) {}
