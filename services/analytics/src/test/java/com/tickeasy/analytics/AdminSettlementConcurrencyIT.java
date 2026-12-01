package com.tickeasy.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.analytics.config.AnalyticsClockConfig;
import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.grpc.BookingSettlementEligibilityPort;
import com.tickeasy.analytics.grpc.CatalogRefundCheckPort;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.AdminSettlementService;
import com.tickeasy.analytics.service.impl.AdminSettlementServiceImpl;
import com.tickeasy.analytics.service.support.AdminDebtMapper;
import com.tickeasy.analytics.service.support.AdminSettlementMapper;
import com.tickeasy.analytics.storage.DebtProofUrlResolver;
import com.tickeasy.analytics.storage.SettlementExportStorage;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@ActiveProfiles("test")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@Import({
  AnalyticsClockConfig.class,
  SettlementOutboxPublisher.class,
  AdminSettlementMapper.class,
  AdminDebtMapper.class,
  SettlementExportStorage.class,
  DebtProofUrlResolver.class,
  AdminSettlementServiceImpl.class,
  AdminSettlementConcurrencyIT.ConcurrencyTestConfig.class
})
class AdminSettlementConcurrencyIT {

  @Container @ServiceConnection
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  @Autowired private SettlementRepository settlementRepository;
  @Autowired private SettlementHoldRepository holdRepository;
  @Autowired private SettlementPayoutRepository payoutRepository;
  @Autowired private AdminSettlementService adminSettlementService;

  @Test
  void concurrentHoldAndPayoutSerializeUnderPessimisticRowLock() throws Exception {
    UUID settlementId =
        settlementRepository
            .save(
                Settlement.builder()
                    .eventId(UUID.randomUUID())
                    .orgId(UUID.randomUUID())
                    .settlementNumber("STL-202611-9999")
                    .status(Settlement.Status.APPROVED)
                    .currency("VND")
                    .grossAmount(1_000_000L)
                    .discountAmount(0L)
                    .organizerDiscountAmount(0L)
                    .platformDiscountAmount(0L)
                    .platformSubsidyAmount(0L)
                    .platformFeeAmount(50_000L)
                    .gatewayFeeAmount(10_000L)
                    .refundedAmount(0L)
                    .organizerReceivableAmount(940_000L)
                    .organizerLiabilityAmount(0L)
                    .orgNetAmount(940_000L)
                    .debtAmount(0L)
                    .approvedBy(UUID.randomUUID())
                    .finalizedAt(Instant.now().minusSeconds(60))
                    .build())
            .getId();

    UUID adminId = UUID.randomUUID();
    CountDownLatch ready = new CountDownLatch(2);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Callable<Boolean> holdTask =
          () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            try {
              adminSettlementService.addHold(
                  settlementId,
                  adminId,
                  new CreateSettlementHoldRequest(
                      SettlementHold.ReasonType.DISPUTE, null, "Concurrent hold"));
              return true;
            } catch (BusinessException ex) {
              return false;
            }
          };

      Callable<Boolean> payoutTask =
          () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            try {
              adminSettlementService.recordPayout(
                  settlementId,
                  adminId,
                  new CreateSettlementPayoutRequest(
                      940_000L,
                      "FT-CONC-" + UUID.randomUUID(),
                      "VCB",
                      "ORG",
                      null,
                      Instant.now().minusSeconds(10),
                      "Concurrent payout"));
              return true;
            } catch (BusinessException ex) {
              return false;
            }
          };

      Future<Boolean> holdResult = executor.submit(holdTask);
      Future<Boolean> payoutResult = executor.submit(payoutTask);
      assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
      start.countDown();

      boolean held = holdResult.get(15, TimeUnit.SECONDS);
      boolean paid = payoutResult.get(15, TimeUnit.SECONDS);
      assertThat(held ^ paid).isTrue();

      Settlement finalState = settlementRepository.findById(settlementId).orElseThrow();
      if (held) {
        assertThat(finalState.getStatus()).isEqualTo(Settlement.Status.ON_HOLD);
        assertThat(holdRepository.findBySettlementIdOrderByCreatedAtAsc(settlementId)).hasSize(1);
        assertThat(payoutRepository.sumAmountBySettlementId(settlementId)).isZero();
      } else {
        assertThat(finalState.getStatus()).isEqualTo(Settlement.Status.PAID);
        assertThat(payoutRepository.sumAmountBySettlementId(settlementId)).isEqualTo(940_000L);
        assertThat(holdRepository.findBySettlementIdOrderByCreatedAtAsc(settlementId)).isEmpty();
      }
    } finally {
      executor.shutdownNow();
    }
  }

  @TestConfiguration
  static class ConcurrencyTestConfig {

    @Bean
    TransactionTemplate transactionTemplate(PlatformTransactionManager transactionManager) {
      return new TransactionTemplate(transactionManager);
    }

    @Bean
    OutboxWriter outboxWriter() {
      return (OutboxMessage message) -> UUID.randomUUID();
    }

    @Bean
    BookingSettlementEligibilityPort bookingSettlementEligibilityPort() {
      return eventId ->
          new BookingSettlementEligibilityPort.EligibilityResult(true, false, false, 0, 0);
    }

    @Bean
    CatalogRefundCheckPort catalogRefundCheckPort() {
      return eventId -> new CatalogRefundCheckPort.PendingRefundStatus(false, 0);
    }
  }
}
