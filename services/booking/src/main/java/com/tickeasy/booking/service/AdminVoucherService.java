package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.voucher.CreatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.PlatformVoucherResponse;
import com.tickeasy.booking.model.dto.voucher.UpdatePlatformVoucherRequest;
import com.tickeasy.booking.model.dto.voucher.VoucherUsageResponse;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import java.util.UUID;

/**
 * Vouchers funded by Tickeasy (discount-promotion-business 2.2), managed by platform admins. They
 * apply to every event, to some categories or to some events; the organizer still receives the list
 * price. Only {@code PLATFORM} vouchers are visible here: an organizer voucher id is reported as
 * not found.
 *
 * <p>Whether category and event ids exist in Catalog is not checked yet: that needs a gRPC
 * contract, which does not exist so far.
 */
public interface AdminVoucherService {

  /**
   * Lists platform vouchers.
   *
   * @param status derived status to keep ({@code DRAFT}, {@code ACTIVE}, {@code PAUSED}, {@code
   *     EXHAUSTED}, {@code EXPIRED}); null for all
   * @param keyword substring of the code; null or blank for all
   * @param targetType {@code ALL}, {@code CATEGORY} or {@code EVENT}; null for all
   * @param pageRequest sortable by {@code createdAt} (default), {@code code}, {@code validFrom},
   *     {@code validUntil} and {@code usedCount}
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_STATUS_INVALID}, {@code
   *     VOUCHER_TARGET_INVALID}, {@code INVALID_PAGE_SORT}
   */
  PageResponse<PlatformVoucherResponse> list(
      String status, String keyword, String targetType, SortablePageRequest pageRequest);

  /**
   * Creates a platform voucher in {@code DRAFT}; it applies to orders only once activated.
   *
   * @param accountId admin recorded as creator
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_CODE_TAKEN}, {@code
   *     VOUCHER_DISCOUNT_INVALID}, {@code VOUCHER_TARGET_INVALID}, {@code VOUCHER_PERIOD_INVALID}
   */
  PlatformVoucherResponse create(UUID accountId, CreatePlatformVoucherRequest request);

  /**
   * Reads one platform voucher with the budget spent so far.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}
   */
  PlatformVoucherResponse get(String voucherId);

  /**
   * Changes the given fields; the merged voucher is validated as on creation. The code is fixed
   * once the voucher has left {@code DRAFT}, and {@code maxUsage} cannot drop below the uses so
   * far.
   *
   * @param accountId admin recorded as last editor
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_CODE_TAKEN}, {@code VOUCHER_CODE_LOCKED}, {@code VOUCHER_DISCOUNT_INVALID}, {@code
   *     VOUCHER_TARGET_INVALID}, {@code VOUCHER_PERIOD_INVALID}, {@code VOUCHER_LIMIT_INVALID}
   */
  PlatformVoucherResponse update(
      UUID accountId, String voucherId, UpdatePlatformVoucherRequest request);

  /**
   * Stops an active voucher from applying to new orders. Pausing a paused voucher changes nothing.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_STATUS_TRANSITION_INVALID} for a draft or expired voucher
   */
  PlatformVoucherResponse pause(UUID accountId, String voucherId);

  /**
   * Publishes a draft or resumes a paused voucher. Activating an active voucher changes nothing.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     VOUCHER_STATUS_TRANSITION_INVALID} when the voucher has expired or has no uses left
   */
  PlatformVoucherResponse activate(UUID accountId, String voucherId);

  /**
   * Lists the orders that used a platform voucher.
   *
   * @param pageRequest sortable by {@code usedAt} ({@code createdAt}, the default, is an alias) and
   *     {@code discountAmount}
   * @throws com.tickeasy.common.exception.BusinessException {@code VOUCHER_NOT_FOUND}, {@code
   *     INVALID_PAGE_SORT}
   */
  PageResponse<VoucherUsageResponse> listUsages(String voucherId, SortablePageRequest pageRequest);
}
