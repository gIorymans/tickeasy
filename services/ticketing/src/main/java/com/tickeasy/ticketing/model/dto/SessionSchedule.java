package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Schedule of one session and display data of its event as Catalog reports them now (GetSession);
 * never stored in Ticketing.
 *
 * @param status {@code SCHEDULED}, {@code CANCELLED} or {@code COMPLETED}
 * @param eventName event display data below is null when Catalog has no value
 * @param eventStatus event status, for example {@code APPROVED} or {@code PUBLISHED}
 * @param organizationId organization owning the parent event, or null when Catalog has no value
 */
public record SessionSchedule(
    UUID sessionId,
    UUID eventId,
    Instant startsAt,
    Instant endsAt,
    Instant checkinOpensAt,
    Instant checkinClosesAt,
    String status,
    LocalizedText eventName,
    String eventSlug,
    String eventStatus,
    LocalizedText venueName,
    LocalizedText venueAddress,
    GeoPoint venueLocation,
    LocalizedText cityName,
    UUID organizationId) {

  public SessionSchedule(
      UUID sessionId,
      UUID eventId,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt,
      String status,
      LocalizedText eventName,
      String eventSlug,
      String eventStatus,
      LocalizedText venueName,
      LocalizedText venueAddress,
      GeoPoint venueLocation,
      LocalizedText cityName) {
    this(
        sessionId,
        eventId,
        startsAt,
        endsAt,
        checkinOpensAt,
        checkinClosesAt,
        status,
        eventName,
        eventSlug,
        eventStatus,
        venueName,
        venueAddress,
        venueLocation,
        cityName,
        null);
  }
}
