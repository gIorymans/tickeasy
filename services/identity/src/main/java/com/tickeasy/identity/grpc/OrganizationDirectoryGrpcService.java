package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.identity.GetOrganizationSummariesRequest;
import com.tickeasy.common.grpc.identity.GetOrganizationSummariesResponse;
import com.tickeasy.common.grpc.identity.OrganizationDirectoryGrpc;
import com.tickeasy.common.grpc.identity.OrganizationSummary;
import com.tickeasy.identity.service.OrganizationDirectoryService;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/** Internal gRPC boundary that resolves organization display names in batches. */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrganizationDirectoryGrpcService
    extends OrganizationDirectoryGrpc.OrganizationDirectoryImplBase {
  static final int MAX_IDS = 200;

  private final OrganizationDirectoryService service;

  /** Returns known organizations; malformed or too many IDs fail with INVALID_ARGUMENT. */
  @Override
  public void getOrganizationSummaries(
      GetOrganizationSummariesRequest request,
      StreamObserver<GetOrganizationSummariesResponse> observer) {
    GetOrganizationSummariesResponse response;
    try {
      Set<UUID> ids = parseIds(request.getOrganizationIdsList());
      List<OrganizationDirectoryService.Summary> summaries = service.findSummaries(ids);
      GetOrganizationSummariesResponse.Builder builder =
          GetOrganizationSummariesResponse.newBuilder();
      for (OrganizationDirectoryService.Summary summary : summaries) {
        OrganizationSummary item =
            OrganizationSummary.newBuilder()
                .setOrganizationId(summary.organizationId().toString())
                .setDisplayName(summary.displayName())
                .build();
        builder.addOrganizations(item);
      }
      response = builder.build();
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Organization directory lookup failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal directory error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }

  private Set<UUID> parseIds(List<String> values) {
    if (values.size() > MAX_IDS) {
      throw Status.INVALID_ARGUMENT
          .withDescription("At most " + MAX_IDS + " organization IDs per call")
          .asRuntimeException();
    }
    Set<UUID> ids = new LinkedHashSet<>();
    for (String value : values) {
      ids.add(parseUuid(value));
    }
    return ids;
  }

  private UUID parseUuid(String value) {
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return uuid;
    } catch (IllegalArgumentException ex) {
      throw Status.INVALID_ARGUMENT
          .withDescription("Identifiers must use UUID format")
          .asRuntimeException();
    }
  }
}
