package com.tickeasy.payment.worker;

import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.service.PaymentResultService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Queries ZaloPay for PENDING transactions, as ZaloPay recommends: it calls back only on success,
 * and a callback can be lost or unreachable (no public URL in local development). Results go
 * through {@link PaymentResultService#reconcile}, the same locked path as a callback.
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "tickeasy.payment.zalopay", name = "enabled", havingValue = "true")
@RequiredArgsConstructor
public class ZaloPayReconcileWorker {

  /** Leaves the first seconds to the callback, so most payments settle without a query. */
  private static final Duration MIN_AGE = Duration.ofSeconds(15);

  /** ZaloPay keeps the query result for a limited time; older rows are left to expiry. */
  private static final Duration MAX_AGE = Duration.ofDays(1);

  private final PaymentTransactionRepository transactionRepository;
  private final PaymentResultService paymentResultService;

  @Scheduled(
      initialDelayString = "${tickeasy.payment.zalopay.reconcile-interval:PT10S}",
      fixedDelayString = "${tickeasy.payment.zalopay.reconcile-interval:PT10S}")
  public void reconcilePending() {
    Instant now = Instant.now();
    List<UUID> pending =
        transactionRepository.findPendingIds(
            PaymentMethod.Provider.ZALOPAY, now.minus(MAX_AGE), now.minus(MIN_AGE));
    for (UUID transactionId : pending) {
      try {
        paymentResultService.reconcile(transactionId);
      } catch (RuntimeException ex) {
        log.warn("Could not reconcile ZaloPay transaction {}", transactionId, ex);
      }
    }
  }
}
