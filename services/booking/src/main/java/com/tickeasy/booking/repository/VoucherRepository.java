package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.VoucherStatus;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VoucherRepository
    extends JpaRepository<Voucher, UUID>, JpaSpecificationExecutor<Voucher> {
  Optional<Voucher> findByCode(String code);

  boolean existsByCode(String code);

  boolean existsByCodeAndIdNot(String code, UUID id);

  List<Voucher> findByEventIdAndStatus(String eventId, VoucherStatus status);

  List<Voucher> findByOrgIdAndEventIdOrderByCreatedAtDesc(UUID orgId, String eventId);

  Optional<Voucher> findByIdAndOrgIdAndEventId(UUID id, UUID orgId, String eventId);

  Optional<Voucher> findByIdAndSponsorType(UUID id, Voucher.SponsorType sponsorType);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select v from Voucher v where v.code=:code")
  Optional<Voucher> findByCodeForUpdate(@Param("code") String code);
}
