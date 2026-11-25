package com.tickeasy.ticketing.model.dto;

import java.time.Instant;

/** Session schedule entry returned when selecting a session to check in. */
public record CheckinSessionResponse(
    String id,
    int sessionNo,
    Instant startsAt,
    Instant endsAt,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    String status) {}
