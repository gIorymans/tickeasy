package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.List;

/** Result of manual ticket search for a specific session. */
public record CheckinTicketSearchResponse(
    List<CheckinTicketResponse> content, int total, Instant serverTime) {}
