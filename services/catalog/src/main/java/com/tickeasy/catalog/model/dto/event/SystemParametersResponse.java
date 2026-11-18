package com.tickeasy.catalog.model.dto.event;

import java.time.Instant;

/** API response representing platform operational system parameters. */
public record SystemParametersResponse(
    Integer reservationTtlSeconds,
    Integer maxTicketsPerOrderDefault,
    Integer waitingRoomThreshold,
    Integer checkinWindowBeforeMinutes,
    Integer checkinWindowAfterMinutes,
    String updatedBy,
    Instant updatedAt) {}
