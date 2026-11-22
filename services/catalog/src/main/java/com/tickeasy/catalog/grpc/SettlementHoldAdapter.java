package com.tickeasy.catalog.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.analytics.CheckRefundEligibilityRequest;
import com.tickeasy.common.grpc.analytics.CheckRefundEligibilityResponse;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldOutcome;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldRequest;
import com.tickeasy.common.grpc.analytics.PlaceRefundHoldResponse;
import com.tickeasy.common.grpc.analytics.ReleaseRefundHoldRequest;
import com.tickeasy.common.grpc.analytics.SettlementHoldGrpc;
import io.grpc.Channel;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Settlement holds in Analytics for organizer refund requests (settlement_hold.proto). */
@Component
@Slf4j
public class SettlementHoldAdapter extends BaseGrpcClient {

  /** Settlement state relevant to a refund request; ids are null without settlement. */
  public record Eligibility(
      boolean settlementExists,
      String settlementId,
      String settlementStatus,
      long paidAmount,
      boolean refundAllowed) {}

  /** Result of placing a hold; ids are null when the event has no settlement yet. */
  public record PlacedHold(
      boolean settlementExists,
      String settlementId,
      String settlementStatus,
      String holdId,
      boolean approvalRevoked) {}

  private final SettlementHoldGrpc.SettlementHoldBlockingStub stub;
  private final long deadlineMs;

  public SettlementHoldAdapter(
      @Qualifier("analyticsChannel") Channel channel,
      @Value("${tickeasy.catalog.analytics.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Analytics gRPC deadline must be positive");
    }
    this.stub = SettlementHoldGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /** Read-only check; never fails because of a payout, refundAllowed is false instead. */
  public Eligibility checkRefundEligibility(UUID organizationId, UUID eventId) {
    CheckRefundEligibilityResponse response =
        call(
            () ->
                stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .checkRefundEligibility(
                        CheckRefundEligibilityRequest.newBuilder()
                            .setOrganizationId(organizationId.toString())
                            .setEventId(eventId.toString())
                            .build()));
    return new Eligibility(
        response.getSettlementExists(),
        blankToNull(response.getSettlementId()),
        blankToNull(response.getSettlementStatus()),
        response.getPaidAmount(),
        response.getRefundAllowed());
  }

  /**
   * Holds the settlement for the request; idempotent by request id.
   *
   * @throws BusinessException {@code CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT} once a payout
   *     succeeded or the settlement can no longer be held, {@code CATALOG_ANALYTICS_UNAVAILABLE}
   *     when Analytics cannot answer
   */
  public PlacedHold placeRefundHold(UUID organizationId, UUID eventId, UUID refundRequestId) {
    PlaceRefundHoldResponse response =
        call(
            () ->
                stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                    .placeRefundHold(
                        PlaceRefundHoldRequest.newBuilder()
                            .setOrganizationId(organizationId.toString())
                            .setEventId(eventId.toString())
                            .setRefundRequestId(refundRequestId.toString())
                            .build()));
    if (response.getOutcome() == PlaceRefundHoldOutcome.NO_SETTLEMENT) {
      return new PlacedHold(false, null, null, null, false);
    }
    return new PlacedHold(
        true,
        blankToNull(response.getSettlementId()),
        blankToNull(response.getSettlementStatus()),
        blankToNull(response.getHoldId()),
        response.getApprovalRevoked());
  }

  /**
   * Compensation: releases only this request's hold. Failures are logged, not thrown, because the
   * caller is already failing; the hold stays ACTIVE and is visible to admins in Analytics.
   */
  public void releaseRefundHoldQuietly(UUID refundRequestId) {
    try {
      call(
          () ->
              stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                  .releaseRefundHold(
                      ReleaseRefundHoldRequest.newBuilder()
                          .setRefundRequestId(refundRequestId.toString())
                          .build()));
    } catch (RuntimeException exception) {
      log.error(
          "Settlement hold of refund request {} could not be released", refundRequestId, exception);
    }
  }

  private <T> T call(Supplier<T> action) {
    try {
      return executeGrpc(action);
    } catch (BusinessException exception) {
      ErrorCode code = exception.getErrorCode();
      if (code == ErrorCode.ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT
          || code == ErrorCode.ANALYTICS_SETTLEMENT_NOT_HOLDABLE) {
        throw new BusinessException(ErrorCode.CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT);
      }
      log.error("Analytics settlement hold RPC rejected with {}", code, exception);
      throw new BusinessException(ErrorCode.CATALOG_ANALYTICS_UNAVAILABLE);
    } catch (StatusRuntimeException exception) {
      log.error("Analytics settlement hold RPC failed", exception);
      throw new BusinessException(ErrorCode.CATALOG_ANALYTICS_UNAVAILABLE);
    }
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }
}
