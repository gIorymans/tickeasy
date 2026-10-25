package com.tickeasy.payment.repository;

import com.tickeasy.payment.model.entity.*;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentWebhookRepository extends JpaRepository<PaymentWebhook, UUID> {
  List<PaymentWebhook> findByTransactionId(UUID id);

  List<PaymentWebhook> findByProviderAndProviderEventId(
      PaymentMethod.Provider provider, String eventId);

  List<PaymentWebhook> findByProcessedFalse();
}
