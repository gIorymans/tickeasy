package com.tickeasy.analytics.grpc;

import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile({"dev", "local"})
public class DevCatalogRefundCheckStub implements CatalogRefundCheckPort {

  @Override
  public PendingRefundStatus checkPendingRefundRequests(UUID eventId) {
    return new PendingRefundStatus(false, 0);
  }
}
