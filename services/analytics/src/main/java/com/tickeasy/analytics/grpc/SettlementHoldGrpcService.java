package com.tickeasy.analytics.grpc;

import com.tickeasy.analytics.service.SettlementHoldService;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.grpc.ErrorMappingInterceptor;
import com.tickeasy.common.grpc.analytics.CheckRefundEligibilityRequest;
import com.tickeasy.common.grpc.analytics.CheckRefundEligibilityResponse;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldOutcome;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldRequest;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldResponse;
import com.tickeasy.common.grpc.analytics.ReleaseRefundHoldRequest;
import com.tickeasy.common.grpc.analytics.ReleaseRefundHoldResponse;
import com.tickeasy.common.grpc.analytics.SettlementHoldGrpc;
import io.grpc.Metadata;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import io.grpc.stub.StreamObserver;
import java.util.UUID;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/** Internal gRPC boundary for Catalog to hold settlements while organizer refunds run. */
@Service
@RequiredArgsConstructor
@Slf4j
public class SettlementHoldGrpcService extends SettlementHoldGrpc.SettlementHoldImplBase {
  private final SettlementHoldService service;

  /** Reports whether the event's settlement still accepts refund requests. */
  @Override
  public void checkRefundEligibility(
      CheckRefundEligibilityRequest request,
      StreamObserver<CheckRefundEligibilityResponse> observer) {
    respond(
        observer,
        () -> {
          var eligibility =
              service.checkRefundEligibility(
                  parseUuid(request.getOrganizationId()), parseUuid(request.getEventId()));
          var response =
              CheckRefundEligibilityResponse.newBuilder()
                  .setSettlementExists(eligibility.settlementExists())
                  .setPaidAmount(eligibility.paidAmount())
                  .setRefundAllowed(eligibility.refundAllowed());
          if (eligibility.settlementExists()) {
            response
                .setSettlementId(eligibility.settlementId().toString())
                .setSettlementStatus(eligibility.settlementStatus());
          }
          return response.build();
        });
  }

  /** Holds the event's settlement for one refund request; repeats return the same hold. */
  @Override
  public void placeRefundHold(
      PlaceRefundHoldRequest request, StreamObserver<PlaceRefundHoldResponse> observer) {
    respond(
        observer,
        () -> {
          var hold =
              service.placeRefundHold(
                  parseUuid(request.getOrganizationId()),
                  parseUuid(request.getEventId()),
                  parseUuid(request.getRefundRequestId()));
          if (!hold.settlementExists()) {
            return PlaceRefundHoldResponse.newBuilder()
                .setOutcome(PlaceRefundHoldOutcome.NO_SETTLEMENT)
                .build();
          }
          return PlaceRefundHoldResponse.newBuilder()
              .setOutcome(PlaceRefundHoldOutcome.HOLD_PLACED)
              .setSettlementId(hold.settlementId().toString())
              .setSettlementStatus(hold.settlementStatus())
              .setHoldId(hold.holdId().toString())
              .setApprovalRevoked(hold.approvalRevoked())
              .build();
        });
  }

  /** Releases the hold of one refund request; unknown requests succeed with released = false. */
  @Override
  public void releaseRefundHold(
      ReleaseRefundHoldRequest request, StreamObserver<ReleaseRefundHoldResponse> observer) {
    respond(
        observer,
        () -> {
          var released = service.releaseRefundHold(parseUuid(request.getRefundRequestId()));
          var response = ReleaseRefundHoldResponse.newBuilder().setReleased(released.released());
          if (released.released()) {
            response
                .setSettlementId(released.settlementId().toString())
                .setSettlementStatus(released.settlementStatus());
          }
          return response.build();
        });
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

  private <T> void respond(StreamObserver<T> observer, Supplier<T> operation) {
    T response;
    try {
      response = operation.get();
    } catch (StatusRuntimeException ex) {
      observer.onError(ex);
      return;
    } catch (BusinessException ex) {
      observer.onError(toStatus(ex));
      return;
    } catch (RuntimeException ex) {
      log.error("Settlement hold operation failed", ex);
      observer.onError(
          Status.INTERNAL.withDescription("Internal settlement hold error").asRuntimeException());
      return;
    }
    observer.onNext(response);
    observer.onCompleted();
  }

  // The trailer lets BaseGrpcClient callers rebuild the same BusinessException.
  private StatusRuntimeException toStatus(BusinessException ex) {
    Status status =
        switch (ex.getErrorCode().getStatus()) {
          case 400 -> Status.INVALID_ARGUMENT;
          case 403 -> Status.PERMISSION_DENIED;
          case 404 -> Status.NOT_FOUND;
          case 409 -> Status.FAILED_PRECONDITION;
          default -> Status.INTERNAL;
        };
    Metadata trailers = new Metadata();
    trailers.put(ErrorMappingInterceptor.ERROR_CODE_KEY, ex.getErrorCode().name());
    return status.withDescription(ex.getMessage()).asRuntimeException(trailers);
  }
}
