package com.tickeasy.analytics.service.support;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.OrganizationDirectoryPort;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class SettlementNameResolver {
  static final int MAX_EVENT_NAME_LENGTH = 500;
  static final int MAX_ORGANIZER_NAME_LENGTH = 255;

  private final CatalogEventPort catalogEventPort;
  private final OrganizationDirectoryPort organizationDirectoryPort;

  public SettlementNames resolve(UUID eventId, UUID orgId) {
    CatalogEventPort.CatalogEventSummary event =
        catalogEventPort.listEventsByIds(List.of(eventId)).get(eventId);
    UUID organizationId = orgId != null ? orgId : (event == null ? null : event.organizationId());
    String organizerName =
        organizationId == null
            ? null
            : organizationDirectoryPort
                .findDisplayNames(List.of(organizationId))
                .get(organizationId);
    return new SettlementNames(
        truncate(event == null ? null : event.nameVi(), MAX_EVENT_NAME_LENGTH),
        truncate(event == null ? null : event.nameEn(), MAX_EVENT_NAME_LENGTH),
        truncate(organizerName, MAX_ORGANIZER_NAME_LENGTH));
  }

  private static String truncate(String value, int maxCodePoints) {
    if (value == null || value.codePointCount(0, value.length()) <= maxCodePoints) {
      return value;
    }
    return value.substring(0, value.offsetByCodePoints(0, maxCodePoints));
  }

  public record SettlementNames(String eventNameVi, String eventNameEn, String organizerName) {}
}
