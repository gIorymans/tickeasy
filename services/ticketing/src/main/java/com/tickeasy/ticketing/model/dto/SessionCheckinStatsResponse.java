package com.tickeasy.ticketing.model.dto;

import java.time.Instant;

/** Realtime session check-in counter summary returned to the Scanner App. */
public record SessionCheckinStatsResponse(
    String sessionId,
    String eventId,
    long totalTickets,
    long checkedInTickets,
    long remainingTickets,
    int checkinRateBp,
    Instant serverTime) {}
