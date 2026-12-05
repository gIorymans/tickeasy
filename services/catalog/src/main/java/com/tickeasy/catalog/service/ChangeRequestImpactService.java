package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.ChangeRequestImpactResponse;

/** Who a change request would affect, for the administrator reviewing it. */
public interface ChangeRequestImpactService {

  /**
   * Sales of the sessions the request touches: every session when the name or venue changes, only
   * the rescheduled ones when just the schedule changes, none otherwise.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     CATALOG_CHANGE_REQUEST_NOT_FOUND}, or {@code CATALOG_BOOKING_UNAVAILABLE} when Booking
   *     cannot answer
   */
  ChangeRequestImpactResponse getImpact(String requestId);
}
