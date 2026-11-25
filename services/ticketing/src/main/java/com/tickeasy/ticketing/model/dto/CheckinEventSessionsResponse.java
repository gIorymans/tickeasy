package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.List;

/** Sessions of an authorized check-in event together with server clock reference. */
public record CheckinEventSessionsResponse(
    String eventId, List<CheckinSessionResponse> sessions, Instant serverTime) {}
