package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Voucher;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface VoucherRepository extends JpaRepository<Voucher, UUID> {
  Optional<Voucher> findByCode(String code);

  List<Voucher> findByEventIdAndActiveTrue(UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select v from Voucher v where v.code=:code")
  Optional<Voucher> findByCodeForUpdate(@Param("code") String code);
}
