package com.tickeasy.analytics.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsRequest;
import com.tickeasy.common.grpc.catalog.CheckEventPendingRefundsResponse;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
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
public class GrpcCatalogRefundCheckAdapter extends BaseGrpcClient
    implements CatalogRefundCheckPort {

  private final EventSessionGrpc.EventSessionBlockingStub stub;
  private final long deadlineMs;

  public GrpcCatalogRefundCheckAdapter(
      @Qualifier("catalogChannel") Channel channel,
      @Value("${tickeasy.analytics.catalog.grpc-deadline-ms}") long deadlineMs) {
    if (deadlineMs < 1) {
      throw new IllegalArgumentException("Catalog gRPC deadline must be positive");
    }
    this.stub = EventSessionGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  @Override
  public PendingRefundStatus checkPendingRefundRequests(UUID eventId) {
    CheckEventPendingRefundsRequest request =
        CheckEventPendingRefundsRequest.newBuilder().setEventId(eventId.toString()).build();
    CheckEventPendingRefundsResponse response;
    try {
      response =
          executeGrpc(
              () ->
                  stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                      .checkEventPendingRefunds(request));
    } catch (StatusRuntimeException ex) {
      if (ex.getStatus().getCode() == Status.Code.INVALID_ARGUMENT) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error("Catalog CheckEventPendingRefunds failed for event {}", eventId, ex);
      throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
    } catch (BusinessException ex) {
      if (ex.getErrorCode() == ErrorCode.CATALOG_EVENT_ID_INVALID) {
        throw new BusinessException(ErrorCode.ANALYTICS_EVENT_ID_INVALID);
      }
      log.error(
          "Catalog CheckEventPendingRefunds rejected event {} with {}", eventId, ex.getErrorCode());
      throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
    }
    return new PendingRefundStatus(
        response.getHasPendingRefundRequests(), response.getPendingCount());
  }
}
