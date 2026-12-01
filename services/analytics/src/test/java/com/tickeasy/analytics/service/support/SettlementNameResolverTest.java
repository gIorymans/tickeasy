package com.tickeasy.analytics.service.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.OrganizationDirectoryPort;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SettlementNameResolverTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");

  private final CatalogEventPort catalogEventPort = mock(CatalogEventPort.class);
  private final OrganizationDirectoryPort organizationDirectoryPort =
      mock(OrganizationDirectoryPort.class);
  private final SettlementNameResolver resolver =
      new SettlementNameResolver(catalogEventPort, organizationDirectoryPort);

  @Test
  void resolvesEventAndOrganizerNames() {
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID)))
        .thenReturn(
            Map.of(
                EVENT_ID,
                new CatalogEventPort.CatalogEventSummary(
                    EVENT_ID, ORG_ID, "Ten su kien", "Event name", "slug", "APPROVED")));
    when(organizationDirectoryPort.findDisplayNames(List.of(ORG_ID)))
        .thenReturn(Map.of(ORG_ID, "Organizer"));

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, ORG_ID);

    assertThat(names.eventNameVi()).isEqualTo("Ten su kien");
    assertThat(names.eventNameEn()).isEqualTo("Event name");
    assertThat(names.organizerName()).isEqualTo("Organizer");
  }

  @Test
  void returnsNullsWhenDirectoriesReturnNothing() {
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID))).thenReturn(Map.of());
    when(organizationDirectoryPort.findDisplayNames(List.of(ORG_ID))).thenReturn(Map.of());

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, ORG_ID);

    assertThat(names.eventNameVi()).isNull();
    assertThat(names.eventNameEn()).isNull();
    assertThat(names.organizerName()).isNull();
  }

  @Test
  void skipsOrganizationDirectoryWithoutOrganizationId() {
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID))).thenReturn(Map.of());

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, null);

    assertThat(names.organizerName()).isNull();
    verifyNoInteractions(organizationDirectoryPort);
  }

  @Test
  void fallsBackToCatalogOrganizationIdWhenCallerHasNone() {
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID)))
        .thenReturn(
            Map.of(
                EVENT_ID,
                new CatalogEventPort.CatalogEventSummary(
                    EVENT_ID, ORG_ID, "Ten su kien", "Event name", "slug", "APPROVED")));
    when(organizationDirectoryPort.findDisplayNames(List.of(ORG_ID)))
        .thenReturn(Map.of(ORG_ID, "Organizer"));

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, null);

    assertThat(names.organizerName()).isEqualTo("Organizer");
  }

  @Test
  void truncatesNamesToColumnLimits() {
    String longEventName = "a".repeat(700);
    String longOrganizerName = "b".repeat(400);
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID)))
        .thenReturn(
            Map.of(
                EVENT_ID,
                new CatalogEventPort.CatalogEventSummary(
                    EVENT_ID, ORG_ID, longEventName, longEventName, "slug", "APPROVED")));
    when(organizationDirectoryPort.findDisplayNames(List.of(ORG_ID)))
        .thenReturn(Map.of(ORG_ID, longOrganizerName));

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, ORG_ID);

    assertThat(names.eventNameVi()).hasSize(SettlementNameResolver.MAX_EVENT_NAME_LENGTH);
    assertThat(names.eventNameEn()).hasSize(SettlementNameResolver.MAX_EVENT_NAME_LENGTH);
    assertThat(names.organizerName()).hasSize(SettlementNameResolver.MAX_ORGANIZER_NAME_LENGTH);
  }

  @Test
  void truncationDoesNotSplitSurrogatePair() {
    String emoji = "\uD83C\uDFAB";
    String longEventName = "a".repeat(499) + emoji + emoji;
    when(catalogEventPort.listEventsByIds(List.of(EVENT_ID)))
        .thenReturn(
            Map.of(
                EVENT_ID,
                new CatalogEventPort.CatalogEventSummary(
                    EVENT_ID, ORG_ID, longEventName, "Event name", "slug", "APPROVED")));

    SettlementNameResolver.SettlementNames names = resolver.resolve(EVENT_ID, null);

    assertThat(names.eventNameVi()).isEqualTo("a".repeat(499) + emoji);
  }
}
