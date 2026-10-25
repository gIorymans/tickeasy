package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.VoucherUsage;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface VoucherUsageRepository extends JpaRepository<VoucherUsage, UUID> {
  List<VoucherUsage> findByOrderId(UUID id);

  boolean existsByVoucherIdAndAccountId(UUID voucherId, UUID accountId);
}
