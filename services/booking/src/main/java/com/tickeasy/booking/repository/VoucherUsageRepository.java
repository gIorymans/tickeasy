package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.VoucherUsage;
import java.util.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VoucherUsageRepository extends JpaRepository<VoucherUsage, UUID> {
  List<VoucherUsage> findByOrderId(UUID id);

  boolean existsByVoucherIdAndAccountId(UUID voucherId, UUID accountId);

  long countByVoucherIdAndAccountId(UUID voucherId, UUID accountId);

  Page<VoucherUsage> findByVoucherId(UUID voucherId, Pageable pageable);

  /** Discount granted per voucher; a voucher never used is absent from the result. */
  @Query(
      "select u.voucherId as voucherId, sum(u.discountAmount) as total from VoucherUsage u"
          + " where u.voucherId in :voucherIds group by u.voucherId")
  List<VoucherSpendView> sumDiscountByVoucherIds(@Param("voucherIds") Collection<UUID> voucherIds);
}
