package com.tickeasy.analytics.grpc;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface CatalogEventPort {

  CatalogEventSessions getEventSessions(UUID eventId);

  Map<UUID, CatalogEventSummary> listEventsByIds(Collection<UUID> eventIds);

  record CatalogSessionInfo(
      UUID sessionId,
      int sessionNo,
      String status,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt) {}

  record CatalogEventSessions(
      UUID eventId, UUID organizationId, List<CatalogSessionInfo> sessions) {}

  record CatalogEventSummary(
      UUID eventId,
      UUID organizationId,
      String nameVi,
      String nameEn,
      String slug,
      String status) {}
}
