package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.refund.RefundImpactQuery;
import com.tickeasy.catalog.model.dto.refund.RefundImpactResponse;
import java.util.UUID;

/** Estimates what an organizer refund of an event or some of its sessions would cost. */
public interface RefundImpactService {

  /**
   * Tickets, refund amounts, waived platform fee and expected organizer debt per session.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code CATALOG_EVENT_NOT_FOUND}, {@code
   *     CATALOG_REFUND_REQUEST_SCOPE_INVALID}, {@code CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND},
   *     {@code CATALOG_REFUND_REQUEST_NO_SESSION}, {@code CATALOG_FINANCE_CONFIG_UNAVAILABLE} or
   *     {@code CATALOG_BOOKING_UNAVAILABLE}. When Analytics cannot answer, {@code settlement} is
   *     null instead of failing.
   */
  RefundImpactResponse getRefundImpact(
      UUID organizationId, UUID actorId, UUID eventId, RefundImpactQuery query);
}
