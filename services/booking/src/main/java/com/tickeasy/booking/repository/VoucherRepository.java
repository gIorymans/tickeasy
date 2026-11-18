package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.common.enums.VoucherStatus;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface VoucherRepository
    extends JpaRepository<Voucher, UUID>, JpaSpecificationExecutor<Voucher> {
  Optional<Voucher> findByCode(String code);

  boolean existsByCode(String code);

  boolean existsByCodeAndIdNot(String code, UUID id);

  List<Voucher> findByEventIdAndStatus(UUID eventId, VoucherStatus status);

  List<Voucher> findByOrgIdAndEventIdOrderByCreatedAtDesc(UUID orgId, UUID eventId);

  Optional<Voucher> findByIdAndOrgIdAndEventId(UUID id, UUID orgId, UUID eventId);

  Optional<Voucher> findByIdAndSponsorType(UUID id, Voucher.SponsorType sponsorType);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select v from Voucher v where v.code=:code")
  Optional<Voucher> findByCodeForUpdate(@Param("code") String code);

  /**
   * Counts one more use of a voucher when an order using it is paid. The use was held in Redis
   * until then, so the limit was already enforced; the version moves so a concurrent edit of the
   * voucher by its owner does not overwrite the count.
   */
  @Modifying(flushAutomatically = true)
  @Query(
      "update Voucher v set v.usedCount = v.usedCount + 1, v.version = v.version + 1"
          + " where v.id = :id")
  int incrementUsedCount(@Param("id") UUID id);
}
