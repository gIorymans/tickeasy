package com.tickeasy.booking.repository;

import java.util.UUID;

/** Total discount granted through one voucher. */
public interface VoucherSpendView {
  UUID getVoucherId();

  long getTotal();
}
