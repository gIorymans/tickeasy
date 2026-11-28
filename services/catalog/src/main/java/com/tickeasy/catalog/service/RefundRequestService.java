package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.refund.AdminRefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.ApproveRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.CreateRefundRequestRequest;
import com.tickeasy.catalog.model.dto.refund.RefundRequestListQuery;
import com.tickeasy.catalog.model.dto.refund.RefundRequestResponse;
import com.tickeasy.catalog.model.dto.refund.RejectRefundRequestRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

/** Organizer refund requests and their admin review (organizer-refund-request-flow.md). */
public interface RefundRequestService {

  /** Refund requests of one event of the organization, newest first. */
  PageResponse<RefundRequestResponse> listForOrganization(
      UUID organizationId, UUID actorId, UUID eventId, RefundRequestListQuery query);

  /**
   * Claims the sessions, holds the settlement in Analytics, pauses sales and stores the request in
   * PENDING_APPROVAL with a REFUND_REQUEST_SUBMITTED outbox record, all in one transaction. The
   * hold is released again when the transaction rolls back after it was placed.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code CATALOG_EVENT_NOT_FOUND}, {@code
   *     CATALOG_REFUND_REQUEST_EVENT_NOT_ELIGIBLE}, {@code CATALOG_REFUND_REQUEST_SCOPE_INVALID},
   *     {@code CATALOG_REFUND_REQUEST_REASON_TYPE_INVALID}, {@code
   *     CATALOG_REFUND_REQUEST_SESSION_NOT_FOUND}, {@code CATALOG_REFUND_REQUEST_NO_SESSION},
   *     {@code CATALOG_REFUND_REQUEST_SCOPE_CONFLICT}, {@code
   *     CATALOG_REFUND_REQUEST_SETTLEMENT_PAID_OUT} or {@code CATALOG_ANALYTICS_UNAVAILABLE}
   */
  RefundRequestResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateRefundRequestRequest request);

  /** One refund request of the event; a foreign request is reported as not found. */
  RefundRequestResponse getForOrganization(
      UUID organizationId, UUID actorId, UUID eventId, UUID refundRequestId);

  /** Admin queue; without a status filter only PENDING_APPROVAL requests, oldest first. */
  PageResponse<RefundRequestResponse> listForAdmin(AdminRefundRequestListQuery query);

  RefundRequestResponse getForAdmin(UUID refundRequestId);

  /**
   * PENDING_APPROVAL to APPROVED with an ORGANIZER_REFUND_APPROVED outbox record that starts the
   * refund saga; cancelling reasons also cancel the scheduled sessions of the request.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     CATALOG_REFUND_REQUEST_NOT_FOUND}, {@code CATALOG_REFUND_REQUEST_STATUS_INVALID} or {@code
   *     CATALOG_FINANCE_CONFIG_UNAVAILABLE}
   */
  RefundRequestResponse approve(
      UUID adminId, UUID refundRequestId, ApproveRefundRequestRequest request);

  /**
   * PENDING_APPROVAL to REJECTED with an ORGANIZER_REFUND_REJECTED outbox record; the sessions are
   * released for new requests and stay paused.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     CATALOG_REFUND_REQUEST_NOT_FOUND} or {@code CATALOG_REFUND_REQUEST_STATUS_INVALID}
   */
  RefundRequestResponse reject(
      UUID adminId, UUID refundRequestId, RejectRefundRequestRequest request);
}
