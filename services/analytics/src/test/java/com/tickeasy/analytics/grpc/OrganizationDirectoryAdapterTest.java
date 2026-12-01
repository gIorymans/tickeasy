package com.tickeasy.analytics.grpc;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.grpc.identity.GetOrganizationSummariesRequest;
import com.tickeasy.common.grpc.identity.GetOrganizationSummariesResponse;
import com.tickeasy.common.grpc.identity.OrganizationSummary;
import io.grpc.Channel;
import io.grpc.Status;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OrganizationDirectoryAdapterTest {

  private static final UUID ORG_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");

  @Test
  void returnsEmptyMapWithoutCallingIdentityWhenNoIdsRequested() {
    List<String> calls = new ArrayList<>();
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              calls.add(method);
              return GetOrganizationSummariesResponse.getDefaultInstance();
            });
    OrganizationDirectoryAdapter adapter = new OrganizationDirectoryAdapter(channel, 3000L);

    assertThat(adapter.findDisplayNames(List.of())).isEmpty();
    assertThat(adapter.findDisplayNames(null)).isEmpty();
    assertThat(calls).isEmpty();
  }

  @Test
  void deduplicatesIdsAndBatchesAtMostTwoHundredPerCall() {
    List<Integer> batchSizes = new ArrayList<>();
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              GetOrganizationSummariesRequest ids = (GetOrganizationSummariesRequest) request;
              batchSizes.add(ids.getOrganizationIdsCount());
              GetOrganizationSummariesResponse.Builder response =
                  GetOrganizationSummariesResponse.newBuilder();
              for (String organizationId : ids.getOrganizationIdsList()) {
                response.addOrganizations(
                    OrganizationSummary.newBuilder()
                        .setOrganizationId(organizationId)
                        .setDisplayName("Org " + organizationId.substring(0, 8))
                        .build());
              }
              return response.build();
            });
    OrganizationDirectoryAdapter adapter = new OrganizationDirectoryAdapter(channel, 3000L);
    Set<UUID> ids = new LinkedHashSet<>();
    for (int index = 0; index < 201; index++) {
      ids.add(UUID.nameUUIDFromBytes(("org-" + index).getBytes()));
    }
    UUID duplicated = ids.iterator().next();
    List<UUID> requested = new ArrayList<>(ids);
    requested.add(duplicated);

    Map<UUID, String> names = adapter.findDisplayNames(requested);

    assertThat(names).hasSize(201);
    assertThat(batchSizes).containsExactly(200, 1);
    assertThat(names.get(duplicated)).isEqualTo("Org " + duplicated.toString().substring(0, 8));
  }

  @Test
  void degradesToEmptyMapWhenIdentityRejectsTheCall() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.INVALID_ARGUMENT.withDescription("rejected").asRuntimeException();
            });
    OrganizationDirectoryAdapter adapter = new OrganizationDirectoryAdapter(channel, 3000L);

    assertThat(adapter.findDisplayNames(List.of(ORG_ID))).isEmpty();
  }

  @Test
  void degradesToEmptyMapWhenIdentityIsUnavailable() {
    Channel channel =
        new InMemoryUnaryChannel(
            (method, request) -> {
              throw Status.UNAVAILABLE.withDescription("down").asRuntimeException();
            });
    OrganizationDirectoryAdapter adapter = new OrganizationDirectoryAdapter(channel, 3000L);

    assertThat(adapter.findDisplayNames(List.of(ORG_ID))).isEmpty();
  }
}
