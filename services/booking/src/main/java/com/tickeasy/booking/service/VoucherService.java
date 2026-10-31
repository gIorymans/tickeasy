package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.voucher.CreateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.UpdateVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherResponse;
import java.util.List;
import java.util.UUID;

/**
 * Vouchers an organization sponsors for its own events (discount-promotion-business 1.2, 2.1, 3).
 *
 * <p>Every method takes the organization from the {@code X-Organization-Id} header set by the
 * gateway and only sees that organization's vouchers; a voucher of another organization is reported
 * as not found. Whether the event itself belongs to the organization is not checked yet: that needs
 * Catalog over gRPC, which has no contract so far.
 *
 * @throws com.tickeasy.common.exception.ForbiddenException from every method when the caller has no
 *     active organization
 */
public interface VoucherService {

  /**
   * Lists the organization's vouchers of an event, newest first.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_EVENT_ID_INVALID}
   */
  List<VoucherResponse> list(String organizationId, String eventId);

  /**
   * Creates a voucher in {@code DRAFT}; it applies to orders only once activated.
   *
   * @param accountId account recorded as creator
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_EVENT_ID_INVALID},
   *     {@code VOUCHER_CODE_TAKEN}, {@code VOUCHER_DISCOUNT_INVALID}, {@code
   *     VOUCHER_PERIOD_INVALID}
   */
  VoucherResponse create(
      String organizationId, UUID accountId, String eventId, CreateVoucherRequest request);

  /**
   * Reads one voucher.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}
   */
  VoucherResponse get(String organizationId, String eventId, String voucherId);

  /**
   * Changes the given fields of a voucher in any status; the merged voucher is validated as on
   * creation, and {@code maxUsage} cannot drop below the uses so far.
   *
   * @param accountId account recorded as last editor
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_CODE_TAKEN}, {@code VOUCHER_DISCOUNT_INVALID}, {@code VOUCHER_PERIOD_INVALID},
   *     {@code VOUCHER_LIMIT_INVALID}
   */
  VoucherResponse update(
      String organizationId,
      UUID accountId,
      String eventId,
      String voucherId,
      UpdateVoucherRequest request);

  /**
   * Stops an active voucher from applying to new orders. Pausing a paused voucher changes nothing.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_STATUS_TRANSITION_INVALID} for a draft or expired voucher
   */
  VoucherResponse pause(String organizationId, UUID accountId, String eventId, String voucherId);

  /**
   * Publishes a draft or resumes a paused voucher. Activating an active voucher changes nothing.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_STATUS_TRANSITION_INVALID} when the voucher has expired or has no uses left
   */
  VoucherResponse activate(String organizationId, UUID accountId, String eventId, String voucherId);
}
