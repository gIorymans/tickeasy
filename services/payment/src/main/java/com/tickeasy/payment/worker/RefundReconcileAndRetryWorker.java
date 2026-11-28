package com.tickeasy.payment.worker;

import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.repository.RefundRepository;
import com.tickeasy.payment.service.PaymentRefundService;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class RefundReconcileAndRetryWorker {

  private final RefundRepository refundRepository;
  private final PaymentRefundService paymentRefundService;
  private final Clock clock;

  @Scheduled(
      initialDelayString = "${tickeasy.payment.refund.reconcile-interval:PT15S}",
      fixedDelayString = "${tickeasy.payment.refund.reconcile-interval:PT15S}")
  public void processDueRefunds() {
    Instant now = Instant.now(clock);

    List<Refund> unknownRefunds =
        refundRepository.findByStatusAndNextRetryAtLessThanEqual(
            Refund.Status.WAITING_PROVIDER_CONFIRMATION, now);
    for (Refund refund : unknownRefunds) {
      try {
        paymentRefundService.reconcileUnknownRefund(refund.getId());
      } catch (RuntimeException ex) {
        log.warn("Could not reconcile unknown refund {}", refund.getId(), ex);
      }
    }

    List<Refund> pendingRefunds =
        refundRepository.findByStatusAndNextRetryAtLessThanEqual(Refund.Status.PENDING, now);
    for (Refund refund : pendingRefunds) {
      try {
        paymentRefundService.retryPendingRefund(refund.getId());
      } catch (RuntimeException ex) {
        log.warn("Could not retry pending refund {}", refund.getId(), ex);
      }
    }
  }
}
