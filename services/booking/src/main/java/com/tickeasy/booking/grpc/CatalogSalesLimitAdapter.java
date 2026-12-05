package com.tickeasy.booking.grpc;

import com.tickeasy.common.grpc.BaseGrpcClient;
import com.tickeasy.common.grpc.catalog.EventSessionGrpc;
import com.tickeasy.common.grpc.catalog.GetSalesLimitsRequest;
import io.grpc.Channel;
import java.util.concurrent.TimeUnit;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Sales limits the administrator configures in Catalog. An unreachable Catalog never fails a buyer:
 * the last value read applies, and the platform default before any read.
 */
@Slf4j
@Component
public class CatalogSalesLimitAdapter extends BaseGrpcClient {

  private static final int DEFAULT_TICKETS_PER_HOLD = 10;

  private final EventSessionGrpc.EventSessionBlockingStub stub;
  private final long deadlineMs;
  private volatile int lastTicketsPerHold = DEFAULT_TICKETS_PER_HOLD;

  public CatalogSalesLimitAdapter(
      @Qualifier("catalogChannel") Channel channel,
      @Value("${tickeasy.booking.catalog.grpc-deadline-ms}") long deadlineMs) {
    this.stub = EventSessionGrpc.newBlockingStub(channel);
    this.deadlineMs = deadlineMs;
  }

  /** Most tickets one hold may take. */
  public int maxTicketsPerHold() {
    try {
      int limit =
          executeGrpc(
                  () ->
                      stub.withDeadlineAfter(deadlineMs, TimeUnit.MILLISECONDS)
                          .getSalesLimits(GetSalesLimitsRequest.getDefaultInstance()))
              .getMaxTicketsPerHold();
      if (limit > 0) {
        lastTicketsPerHold = limit;
      }
    } catch (RuntimeException ex) {
      log.warn("Catalog sales limits unavailable, keeping {} per hold", lastTicketsPerHold, ex);
    }
    return lastTicketsPerHold;
  }
}
