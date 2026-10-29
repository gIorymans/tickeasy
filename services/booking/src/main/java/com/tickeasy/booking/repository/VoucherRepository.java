package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Voucher;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface VoucherRepository extends JpaRepository<Voucher, UUID> {
  Optional<Voucher> findByCode(String code);

  boolean existsByCode(String code);

  boolean existsByCodeAndIdNot(String code, UUID id);

  List<Voucher> findByEventIdAndStatus(String eventId, Voucher.Status status);

  List<Voucher> findByOrgIdAndEventIdOrderByCreatedAtDesc(UUID orgId, String eventId);

  Optional<Voucher> findByIdAndOrgIdAndEventId(UUID id, UUID orgId, String eventId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select v from Voucher v where v.code=:code")
  Optional<Voucher> findByCodeForUpdate(@Param("code") String code);
}
