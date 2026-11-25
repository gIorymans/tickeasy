package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.List;

/** Paginated offline ticket dataset together with the session check-in window and server time. */
public record CheckinTicketPageResponse(
    List<CheckinTicketResponse> content,
    int page,
    int pageSize,
    long totalElements,
    int totalPages,
    boolean hasNext,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    Instant serverTime) {}
