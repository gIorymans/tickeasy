package com.tickeasy.ticketing.model.dto;

/** Event assigned to the current staff account for check-in operations. */
public record CheckinEventResponse(
    String id,
    String organizationId,
    String slug,
    String status,
    LocalizedText name,
    LocalizedText venueName,
    LocalizedText venueAddress,
    LocalizedText cityName,
    String bannerUrl,
    String role,
    boolean canCheckin) {}
