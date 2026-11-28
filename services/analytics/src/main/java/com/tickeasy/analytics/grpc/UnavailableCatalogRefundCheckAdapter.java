package com.tickeasy.analytics.grpc;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile({"!dev & !local"})
public class UnavailableCatalogRefundCheckAdapter implements CatalogRefundCheckPort {

  @Override
  public PendingRefundStatus checkPendingRefundRequests(UUID eventId) {
    throw new BusinessException(ErrorCode.ANALYTICS_CATALOG_UNAVAILABLE);
  }
}
