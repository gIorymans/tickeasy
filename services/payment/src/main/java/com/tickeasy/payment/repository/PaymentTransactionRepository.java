package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.*;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface PaymentTransactionRepository extends JpaRepository<PaymentTransaction, UUID> {
  List<PaymentTransaction> findByOrderId(UUID id);

  Optional<PaymentTransaction> findByIdempotencyKey(String key);

  Optional<PaymentTransaction> findByProviderAndProviderTransId(
      PaymentMethod.Provider provider, String id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select p from PaymentTransaction p where p.id=:id")
  Optional<PaymentTransaction> findByIdForUpdate(@Param("id") UUID id);
}
