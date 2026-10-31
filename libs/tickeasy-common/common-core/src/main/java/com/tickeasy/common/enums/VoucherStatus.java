package com.tickeasy.common.enums;

/**
 * Lifecycle of a voucher (discount-promotion-business 3.3).
 *
 * <p>Only {@link #DRAFT}, {@link #ACTIVE} and {@link #PAUSED} are stored; {@link #EXHAUSTED} and
 * {@link #EXPIRED} are derived from the uses and the validity period so they never go stale.
 */
public enum VoucherStatus {
  DRAFT,
  ACTIVE,
  PAUSED,
  EXHAUSTED,
  EXPIRED
}
