package com.tickeasy.analytics.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.identity.GetOrganizationSummariesRequest;
import com.tickeasy.common.grpc.identity.GetOrganizationSummariesResponse;
import com.tickeasy.common.grpc.identity.OrganizationDirectoryGrpc;
import com.tickeasy.common.grpc.identity.OrganizationSummary;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class OrganizationDirectoryAdapter extends BaseGrpcClient
    implements OrganizationDirectoryPort {
  private static final int BATCH_SIZE = 200;

  private final OrganizationDirectoryGrpc.OrganizationDirectoryBlockingStub stub;
  private final long deadlineMs;

  public OrganizationDirectoryAdapter(
      @Qualifier("identityAuthorizationChannel") Channel channel,
      @Value("${tickeasy.analytics.identity.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Identity gRPC deadline must be positive");
    }
    this.stub = OrganizationDirectoryGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  @Override
  public Map<UUID, String> findDisplayNames(Collection<UUID> organizationIds) {
    if (organizationIds == null || organizationIds.isEmpty()) {
      return Map.of();
    }
    List<String> ids = organizationIds.stream().distinct().map(UUID::toString).toList();
    Map<UUID, String> names = new HashMap<>();
    for (int start = 0; start < ids.size(); start += BATCH_SIZE) {
      List<String> batch = ids.subList(start, Math.min(start + BATCH_SIZE, ids.size()));
      for (OrganizationSummary summary : fetch(batch)) {
        names.put(UUID.fromString(summary.getOrganizationId()), summary.getDisplayName());
      }
    }
    return names;
  }

  private List<OrganizationSummary> fetch(List<String> organizationIds) {
    GetOrganizationSummariesRequest request =
        GetOrganizationSummariesRequest.newBuilder()
            .addAllOrganizationIds(new ArrayList<>(organizationIds))
            .build();
    try {
      GetOrganizationSummariesResponse response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .getOrganizationSummaries(request));
      return response.getOrganizationsList();
    } catch (StatusRuntimeException | BusinessException exception) {
      log.warn(
          "Identity organization directory unavailable; organizer names are omitted", exception);
      return List.of();
    }
  }
}
