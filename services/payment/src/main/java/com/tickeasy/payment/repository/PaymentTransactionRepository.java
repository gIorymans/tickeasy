package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {
  List<PaymentTransaction> findByOrderId(UUID id);

  List<PaymentTransaction> findByOrderIdOrderByCreatedAtDesc(UUID orderId);

  /**
   * Locks the PENDING transactions of an order with expires_at at or before {@code expiredBefore}
   * (callers pass now minus the expiry grace); rows another transaction moved out of PENDING
   * meanwhile are skipped by the re-checked WHERE clause.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  List<PaymentTransaction> findByOrderIdAndStatusAndExpiresAtLessThanEqual(
      UUID orderId, PaymentTransaction.Status status, Instant expiredBefore);

  boolean existsByOrderIdAndStatus(UUID orderId, PaymentTransaction.Status status);

  Optional<PaymentTransaction> findByIdempotencyKey(String key);

  Optional<PaymentTransaction> findByProviderAndProviderTransId(
      PaymentMethod.Provider provider, String id);

  /** Ids of PENDING transactions of one provider created inside the given window. */
  @Query(
      "select p.id from PaymentTransaction p where p.provider = :provider"
          + " and p.status = com.tickeasy.payment.model.entity.PaymentTransaction.Status.PENDING"
          + " and p.createdAt between :createdFrom and :createdTo order by p.createdAt")
  List<UUID> findPendingIds(
      @Param("provider") PaymentMethod.Provider provider,
      @Param("createdFrom") Instant createdFrom,
      @Param("createdTo") Instant createdTo);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from PaymentTransaction p where p.id=:id")
  Optional<PaymentTransaction> findByIdForUpdate(@Param("id") UUID id);
}
