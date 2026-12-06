package com.tickeasy.analytics.grpc;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsRequest;
import com.tickeasy.common.grpc.analytics.HasUnpaidDebtsResponse;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsRequest;
import com.tickeasy.common.grpc.analytics.HasUnsettledPayoutsResponse;
import com.tickeasy.common.grpc.analytics.OrganizationSettlementGrpc;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.EnumSet;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Internal gRPC boundary for Identity to check organization settlement/debt closure constraints.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class OrganizationSettlementGrpcService
    extends OrganizationSettlementGrpc.OrganizationSettlementImplBase {

  private static final Set<Settlement.Status> UNSETTLED_STATUSES =
      EnumSet.of(
          Settlement.Status.CALCULATED,
          Settlement.Status.ON_HOLD,
          Settlement.Status.APPROVED,
          Settlement.Status.PARTIALLY_PAID);

  private final SettlementRepository settlementRepository;
  private final OrganizerDebtRepository organizerDebtRepository;

  @Override
  public void hasUnsettledPayouts(
      HasUnsettledPayoutsRequest request, StreamObserver<HasUnsettledPayoutsResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orgId = parseUuid(request.getOrganizationId());
          boolean hasUnsettled =
              settlementRepository.existsByOrgIdAndStatusIn(orgId, UNSETTLED_STATUSES);
          return HasUnsettledPayoutsResponse.newBuilder()
              .setHasUnsettledPayouts(hasUnsettled)
              .build();
        });
  }

  @Override
  public void hasUnpaidDebts(
      HasUnpaidDebtsRequest request, StreamObserver<HasUnpaidDebtsResponse> observer) {
    respond(
        observer,
        () -> {
          UUID orgId = parseUuid(request.getOrganizationId());
          boolean hasUnpaid =
              organizerDebtRepository.existsByOrgIdAndStatus(orgId, OrganizerDebt.Status.UNPAID);
          return HasUnpaidDebtsResponse.newBuilder().setHasUnpaidDebts(hasUnpaid).build();
        });
  }

  private UUID parseUuid(String value) {
    try {
      UUID uuid = UUID.fromString(value);
      if (!uuid.toString().equalsIgnoreCase(value)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return uuid;
    } catch (IllegalArgumentException | NullPointerException ex) {
      throw Status.INVALID_ARGUMENT
          .withDescription("Organization id must use UUID format")
          .asRuntimeException();
    }
  }

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (RuntimeException ex) {
      log.error("Analytics organization settlement gRPC call failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal analytics error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }
}
