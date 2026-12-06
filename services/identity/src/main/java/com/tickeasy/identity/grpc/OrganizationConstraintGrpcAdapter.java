package com.tickeasy.identity.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsRequest;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsRequest;
import com.tickeasy.common.grpc.analytics.OrganizationSettlementGrpc;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.HasUnfinishedEventsRequest;
import io.grpc.Channel;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Adapter for checking cross-service constraints on organizations via gRPC before closure. */
@Component
public class OrganizationConstraintGrpcAdapter extends BaseGrpcClient {

  private final EventSessionGrpc.EventSessionBlockingStub catalog;
  private final OrganizationSettlementGrpc.OrganizationSettlementBlockingStub analytics;
  private final long deadlineMs;

  protected OrganizationConstraintGrpcAdapter() {
    this.catalog = null;
    this.analytics = null;
    this.deadlineMs = 0L;
  }

  @Autowired
  public OrganizationConstraintGrpcAdapter(
      @Qualifier("catalogChannel") Channel catalogChannel,
      @Qualifier("analyticsChannel") Channel analyticsChannel,
      @Value("${tickeasy.identity.organization-constraints.grpc-deadline-ms:3000}")
          long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Organization constraint gRPC deadline must be positive");
    }
    this.catalog = EventSessionGrpc.newBlockingStub(catalogChannel);
    this.analytics = OrganizationSettlementGrpc.newBlockingStub(analyticsChannel);
    this.deadlineMs = deadlineMs;
  }

  public boolean hasUnfinishedEvents(UUID orgId) {
    HasUnfinishedEventsRequest request =
        HasUnfinishedEventsRequest.newBuilder().setOrganizationId(orgId.toString()).build();
    return executeGrpc(
            () ->
                catalog
                    .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .hasUnfinishedEvents(request))
        .getHasUnfinishedEvents();
  }

  public boolean hasUnsettledPayouts(UUID orgId) {
    HasUnsettledPayoutsRequest request =
        HasUnsettledPayoutsRequest.newBuilder().setOrganizationId(orgId.toString()).build();
    return executeGrpc(
            () ->
                analytics
                    .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .hasUnsettledPayouts(request))
        .getHasUnsettledPayouts();
  }

  public boolean hasUnpaidDebts(UUID orgId) {
    HasUnpaidDebtsRequest request =
        HasUnpaidDebtsRequest.newBuilder().setOrganizationId(orgId.toString()).build();
    return executeGrpc(
            () ->
                analytics
                    .withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .hasUnpaidDebts(request))
        .getHasUnpaidDebts();
  }
}
