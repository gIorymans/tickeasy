package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.FeeSource;
import java.time.Instant;
import java.util.UUID;

public record AdminEventSummaryResponse(
    String id,
    UUID orgId,
    String slug,
    LocalizedText name,
    String bannerUrl,
    EventStatus status,
    boolean salePaused,
    Instant saleStartAt,
    Instant saleEndAt,
    Instant createdAt,
    Integer feeRateBp,
    FeeSource feeSource,
    Instant feeLockedAt,
    Instant firstApprovedAt) {}
