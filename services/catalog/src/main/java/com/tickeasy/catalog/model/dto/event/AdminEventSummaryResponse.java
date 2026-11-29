package com.tickeasy.catalog.model.dto.event;

import java.time.Instant;
import java.util.UUID;

/**
 * One published event in the platform admin list. Sales figures live in Booking and Analytics and
 * are not part of this record.
 *
 * @param saleState {@code ON_SALE}, {@code SALE_PAUSED} or {@code UPCOMING} (approved, sale not
 *     opened yet)
 * @param pausedAt when sales were paused; null while they run
 * @param pauseReason reason given for the pause; null while sales run or when none was given
 * @param minPrice lowest ticket price in VND; null before ticket classes are priced
 * @param maxPrice highest ticket price in VND; null before ticket classes are priced
 * @param nextSessionStartsAt start of the next scheduled session; null when none is left
 * @param upcomingSessionCount scheduled sessions that have not ended yet
 */
public record AdminEventSummaryResponse(
    UUID id,
    String slug,
    UUID orgId,
    LocalizedText name,
    LocalizedText categoryName,
    LocalizedText venueName,
    LocalizedText cityName,
    String bannerUrl,
    String saleState,
    Instant saleStartAt,
    Instant saleEndAt,
    Instant pausedAt,
    String pauseReason,
    boolean featured,
    Long minPrice,
    Long maxPrice,
    String currency,
    Integer feeRateBp,
    Instant firstApprovedAt,
    Instant nextSessionStartsAt,
    int upcomingSessionCount,
    int sessionCount) {}
