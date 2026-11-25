package com.tickeasy.ticketing.model.dto;

import java.util.UUID;

/** Catalog projection of an event returned for check-in staff listings. */
public record CheckinEventSummaryInfo(
    UUID eventId,
    UUID organizationId,
    String slug,
    String status,
    LocalizedText name,
    LocalizedText venueName,
    LocalizedText venueAddress,
    LocalizedText cityName,
    String bannerUrl) {}
