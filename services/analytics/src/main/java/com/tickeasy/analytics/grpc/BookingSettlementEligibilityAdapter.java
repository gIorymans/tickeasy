package com.tickeasy.analytics.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.booking.BookingOrderGrpc;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityRequest;
import com.tickeasy.common.grpc.booking.CheckEventSettlementEligibilityResponse;
import io.grpc.Channel;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class BookingSettlementEligibilityAdapter extends BaseGrpcClient
    implements BookingSettlementEligibilityPort {

  private final BookingOrderGrpc.BookingOrderBlockingStub stub;
  private final long deadlineMs;

  public BookingSettlementEligibilityAdapter(
      @Qualifier("bookingChannel") Channel channel,
      @Value("${tickeasy.analytics.booking.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Booking gRPC deadline must be positive");
    }
    this.stub = BookingOrderGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  @Override
  public EligibilityResult checkEventSettlementEligibility(UUID eventId) {
    CheckEventSettlementEligibilityRequest request =
        CheckEventSettlementEligibilityRequest.newBuilder().setEventId(eventId.toString()).build();
    CheckEventSettlementEligibilityResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .checkEventSettlementEligibility(request));
    } catch (StatusRuntimeException ex) {
      if (ex.getStatus().getCode() == Status.Code.INVALID_ARGUMENT) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error("Booking CheckEventSettlementEligibility failed for event {}", eventId, ex);
      throw new BusinessException(ErrorCode.ANALYTICS_BOOKING_UNAVAILABLE);
    } catch (BusinessException ex) {
      ErrorCode code = ex.getErrorCode();
      if ("BOOKING_EVENT_ID_INVALID".equals(code.name())
          || code == ErrorCode.ANALYTICS_EVENT_ID_INVALID) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error("Booking CheckEventSettlementEligibility rejected event {} with {}", eventId, code);
      throw new BusinessException(ErrorCode.ANALYTICS_BOOKING_UNAVAILABLE);
    }
    return new EligibilityResult(
        response.getEligible(),
        response.getHasPendingCancellations(),
        response.getHasPendingRefundBatches(),
        response.getPendingCancellationCount(),
        response.getPendingRefundBatchCount());
  }
}
