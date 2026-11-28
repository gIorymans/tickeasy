package com.tickeasy.payment.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.payment.config.PaymentFeeProperties;
import com.tickeasy.payment.config.PaymentRefundProperties;
import com.tickeasy.payment.event.producer.PaymentEventProducer;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.payment.model.dto.event.RefundFailedPayload;
import com.tickeasy.payment.model.dto.event.RefundRetryScheduledPayload;
import com.tickeasy.payment.model.dto.event.RefundStatusUnknownPayload;
import com.tickeasy.payment.model.dto.event.RefundSucceededPayload;
import com.tickeasy.payment.model.dto.event.RefundSupersededPayload;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.provider.PaymentProvider;
import com.tickeasy.payment.provider.PaymentProviderRegistry;
import com.tickeasy.payment.provider.ProviderRefundRequest;
import com.tickeasy.payment.provider.ProviderRefundResult;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.repository.RefundRepository;
import com.tickeasy.payment.service.PaymentRefundService;
import com.tickeasy.payment.worker.RefundReconcileAndRetryWorker;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;

class PaymentRefundServiceImplTest {

  private static final UUID ORDER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SESSION_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID BUYER_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID TX_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID CANCELLATION_ID =
      UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final UUID REQUEST_ID = UUID.fromString("88888888-8888-4888-8888-888888888888");
  private static final UUID BATCH_ID = UUID.fromString("99999999-9999-4999-8999-999999999999");
  private static final Instant NOW = Instant.parse("2026-12-01T12:00:00Z");
  private static final List<Refund.Status> ACTIVE_STATUSES =
      List.of(
          Refund.Status.PENDING,
          Refund.Status.WAITING_PROVIDER_CONFIRMATION,
          Refund.Status.SUCCESS);

  private RefundRepository refundRepository;
  private PaymentTransactionRepository transactionRepository;
  private PaymentProvider provider;
  private OutboxWriter outboxWriter;
  private MutableClock clock;
  private PaymentRefundServiceImpl service;

  @BeforeEach
  void setUp() {
    refundRepository = mock(RefundRepository.class);
    transactionRepository = mock(PaymentTransactionRepository.class);
    provider = mock(PaymentProvider.class);
    when(provider.provider()).thenReturn(PaymentMethod.Provider.ZALOPAY);
    PaymentProviderRegistry registry = new PaymentProviderRegistry(List.of(provider));
    outboxWriter = mock(OutboxWriter.class);
    when(outboxWriter.write(any(OutboxMessage.class))).thenAnswer(inv -> UUID.randomUUID());

    PaymentEventProducer eventProducer = new PaymentEventProducer(outboxWriter);
    PaymentFeeProperties feeProperties = new PaymentFeeProperties(200, 100, "finance-v1");
    PaymentRefundProperties refundProperties =
        new PaymentRefundProperties(
            3,
            Duration.ofSeconds(30),
            Duration.ofMinutes(5),
            Duration.ofSeconds(45),
            Duration.ofSeconds(15));
    PlatformTransactionManager txManager = mock(PlatformTransactionManager.class);
    when(txManager.getTransaction(any(TransactionDefinition.class)))
        .thenAnswer(inv -> new SimpleTransactionStatus());
    clock = new MutableClock(NOW);

    service =
        new PaymentRefundServiceImpl(
            refundRepository,
            transactionRepository,
            registry,
            eventProducer,
            feeProperties,
            refundProperties,
            clock,
            txManager);
  }

  @Test
  void buyerCancellationHappyPathMapsSourceTypeComputesFeesAndEmitsSucceeded() {
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    AtomicReference<Refund> stored = new AtomicReference<>();
    stubSingleRefundPersistence(stored);
    when(refundRepository.findByIdempotencyKey("buyer-cancel:" + CANCELLATION_ID))
        .thenReturn(Optional.empty());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES))).thenReturn(0L);
    when(provider.refund(any(ProviderRefundRequest.class)))
        .thenReturn(ProviderRefundResult.success("zp-rf-1", "1"));

    UUID envelopeId = UUID.randomUUID();
    service.handleRefundRequested(buyerRequest(700_000L), envelope(envelopeId, "corr-buyer"));

    Refund saved = stored.get();
    assertThat(saved.getSourceType()).isEqualTo(Refund.SourceType.BUYER_ORDER_CANCELLATION);
    assertThat(saved.getStatus()).isEqualTo(Refund.Status.SUCCESS);
    assertThat(saved.getGatewayFeeRateBp()).isEqualTo(100);
    assertThat(saved.getGatewayFeeAmount()).isEqualTo(7_000L);
    assertThat(saved.getNetRefundAmount()).isEqualTo(693_000L);
    assertThat(saved.getProviderRefundId()).isEqualTo("zp-rf-1");
    assertThat(saved.getAttemptCount()).isEqualTo(1);

    OutboxMessage msg = captureSingleOutbox();
    assertThat(msg.topic()).isEqualTo(KafkaTopics.PAYMENT_TOPIC);
    assertThat(msg.aggregateType()).isEqualTo("ORDER");
    assertThat(msg.aggregateId()).isEqualTo(ORDER_ID.toString());
    assertThat(msg.eventType()).isEqualTo("REFUND_SUCCEEDED");
    assertThat(msg.correlationId()).isEqualTo("corr-buyer");
    assertThat(msg.causationId()).isEqualTo(envelopeId.toString());

    RefundSucceededPayload payload = (RefundSucceededPayload) msg.payload();
    assertThat(payload.sourceType()).isEqualTo("BUYER_CANCELLATION");
    assertThat(payload.reasonType()).isEqualTo("BUYER_CANCELLED");
    assertThat(payload.orderCancellationId()).isEqualTo(CANCELLATION_ID);
    assertThat(payload.refundAmount()).isEqualTo(700_000L);
    assertThat(payload.gatewayFeeAmount()).isEqualTo(7_000L);
    assertThat(payload.feeConfigVersion()).isEqualTo("finance-v1");
    assertThat(payload.currency()).isEqualTo("VND");
    assertThat(payload.completedAt()).isEqualTo(NOW);
  }

  @Test
  void organizerRefundHappyPathEmitsOrganizerRefundSourceType() {
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    AtomicReference<Refund> stored = new AtomicReference<>();
    stubSingleRefundPersistence(stored);
    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.empty());
    when(refundRepository.findByOrderIdAndSourceTypeAndStatus(
            ORDER_ID, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED))
        .thenReturn(List.of());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES)))
        .thenReturn(700_000L);
    when(provider.refund(any(ProviderRefundRequest.class)))
        .thenReturn(ProviderRefundResult.success("zp-rf-2", "1"));

    service.handleRefundRequested(organizerRequest(300_000L), envelope(UUID.randomUUID(), "c2"));

    Refund saved = stored.get();
    assertThat(saved.getSourceType()).isEqualTo(Refund.SourceType.ORGANIZER_CANCELLATION);
    assertThat(saved.getStatus()).isEqualTo(Refund.Status.SUCCESS);

    RefundSucceededPayload payload = (RefundSucceededPayload) captureSingleOutbox().payload();
    assertThat(payload.sourceType()).isEqualTo("ORGANIZER_REFUND");
    assertThat(payload.refundRequestId()).isEqualTo(REQUEST_ID);
    assertThat(payload.refundBatchId()).isEqualTo(BATCH_ID);
    assertThat(payload.refundAmount()).isEqualTo(300_000L);
  }

  @Test
  void idempotencyKeySkipsExistingActiveOrCompletedRefund() {
    Refund existing =
        Refund.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .status(Refund.Status.SUCCESS)
            .idempotencyKey("buyer-cancel:" + CANCELLATION_ID)
            .build();
    when(refundRepository.findByIdempotencyKey("buyer-cancel:" + CANCELLATION_ID))
        .thenReturn(Optional.of(existing));

    service.handleRefundRequested(buyerRequest(700_000L), envelope(UUID.randomUUID(), "corr"));

    verify(refundRepository, never()).saveAndFlush(any());
    verify(provider, never()).refund(any());
    verify(provider, never()).queryRefund(any());
    verifyNoInteractions(outboxWriter);
  }

  @Test
  void organizerManualRetryReusesFailedRefundWithSameIdempotencyKey() {
    UUID existingRefundId = UUID.randomUUID();
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    Refund existingFailed =
        Refund.builder()
            .id(existingRefundId)
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .orgId(ORG_ID)
            .refundRequestId(REQUEST_ID)
            .refundBatchId(BATCH_ID)
            .sourceType(Refund.SourceType.ORGANIZER_CANCELLATION)
            .provider(PaymentMethod.Provider.ZALOPAY)
            .refundAmount(500_000L)
            .currency("VND")
            .gatewayFeeRateBp(100)
            .feeConfigVersion("finance-v1")
            .gatewayFeeAmount(5_000L)
            .netRefundAmount(495_000L)
            .status(Refund.Status.FAILED)
            .idempotencyKey(REQUEST_ID + ":" + ORDER_ID)
            .reasonType("SESSION_CANCELLED")
            .attemptCount(3)
            .maxAttempts(3)
            .lastErrorCode("TIMEOUT")
            .lastErrorMessage("Timed out")
            .createdAt(NOW.minusSeconds(300))
            .build();

    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.of(existingFailed));
    when(refundRepository.findByOrderIdAndSourceTypeAndStatus(
            ORDER_ID, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED))
        .thenReturn(List.of());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES))).thenReturn(0L);
    when(refundRepository.saveAndFlush(existingFailed)).thenReturn(existingFailed);
    when(refundRepository.findById(existingRefundId)).thenReturn(Optional.of(existingFailed));
    when(refundRepository.findByIdForUpdate(existingRefundId))
        .thenReturn(Optional.of(existingFailed));
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(provider.refund(any(ProviderRefundRequest.class)))
        .thenReturn(ProviderRefundResult.success("zp-rf-retry-ok", "1"));

    service.handleRefundRequested(organizerRequest(500_000L), envelope(UUID.randomUUID(), "c-m"));

    assertThat(existingFailed.getStatus()).isEqualTo(Refund.Status.SUCCESS);
    assertThat(existingFailed.getAttemptCount()).isEqualTo(4);
    assertThat(existingFailed.getMaxAttempts()).isEqualTo(4);
    assertThat(existingFailed.getProviderRefundId()).isEqualTo("zp-rf-retry-ok");
    verify(outboxWriter, times(1)).write(any());
  }

  @Test
  void rejectsWhenActiveAndSucceededPlusRequestedExceedsTransactionAmount() {
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    AtomicReference<Refund> stored = new AtomicReference<>();
    stubSingleRefundPersistence(stored);
    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.empty());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES)))
        .thenReturn(800_000L);

    service.handleRefundRequested(organizerRequest(300_000L), envelope(UUID.randomUUID(), "c-cap"));

    assertThat(stored.get().getStatus()).isEqualTo(Refund.Status.FAILED);
    assertThat(stored.get().getLastErrorCode()).isEqualTo("REFUND_LIMIT_EXCEEDED");
    verify(provider, never()).refund(any());
    verify(provider, never()).queryRefund(any());

    OutboxMessage msg = captureSingleOutbox();
    assertThat(msg.eventType()).isEqualTo("REFUND_FAILED");
    RefundFailedPayload payload = (RefundFailedPayload) msg.payload();
    assertThat(payload.sourceType()).isEqualTo("ORGANIZER_REFUND");
    assertThat(payload.errorCode()).isEqualTo("REFUND_LIMIT_EXCEEDED");
    assertThat(payload.attemptCount()).isEqualTo(1);
  }

  @Test
  void organizerRefundSupersedesFailedBuyerRefundInSamePreparationTransaction() {
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    AtomicReference<Refund> storedOrgRefund = new AtomicReference<>();
    stubSingleRefundPersistence(storedOrgRefund);
    Refund failedBuyerRefund =
        Refund.builder()
            .id(UUID.randomUUID())
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .orderCancellationId(CANCELLATION_ID)
            .sourceType(Refund.SourceType.BUYER_ORDER_CANCELLATION)
            .status(Refund.Status.FAILED)
            .nextRetryAt(NOW)
            .build();

    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.empty());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES))).thenReturn(0L);
    when(refundRepository.findByOrderIdAndSourceTypeAndStatus(
            ORDER_ID, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED))
        .thenReturn(List.of(failedBuyerRefund));
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(provider.refund(any(ProviderRefundRequest.class)))
        .thenReturn(ProviderRefundResult.success("zp-rf-org", "1"));

    service.handleRefundRequested(organizerRequest(1_000_000L), envelope(UUID.randomUUID(), "c-s"));

    assertThat(failedBuyerRefund.getStatus()).isEqualTo(Refund.Status.SUPERSEDED);
    assertThat(failedBuyerRefund.getSupersededByRefundId())
        .isEqualTo(storedOrgRefund.get().getId());
    assertThat(failedBuyerRefund.getNextRetryAt()).isNull();

    ArgumentCaptor<OutboxMessage> captor = ArgumentCaptor.forClass(OutboxMessage.class);
    verify(outboxWriter, times(2)).write(captor.capture());
    List<OutboxMessage> messages = captor.getAllValues();
    assertThat(messages.get(0).eventType()).isEqualTo("REFUND_SUPERSEDED");
    RefundSupersededPayload superseded = (RefundSupersededPayload) messages.get(0).payload();
    assertThat(superseded.refundId()).isEqualTo(failedBuyerRefund.getId());
    assertThat(superseded.orderCancellationId()).isEqualTo(CANCELLATION_ID);
    assertThat(superseded.supersededByRefundId()).isEqualTo(storedOrgRefund.get().getId());
    assertThat(superseded.refundRequestId()).isEqualTo(REQUEST_ID);
    assertThat(messages.get(1).eventType()).isEqualTo("REFUND_SUCCEEDED");
  }

  @Test
  void transitionsThroughUnknownRetryAndExhaustedFailedStatesAndWorkerReconciles() {
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    AtomicReference<Refund> stored = new AtomicReference<>();
    stubSingleRefundPersistence(stored);
    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.empty());
    when(refundRepository.findByOrderIdAndSourceTypeAndStatus(
            ORDER_ID, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED))
        .thenReturn(List.of());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES))).thenReturn(0L);

    when(provider.refund(any()))
        .thenReturn(ProviderRefundResult.unknown("PROCESSING", "Gateway timeout"));
    service.handleRefundRequested(organizerRequest(500_000L), envelope(UUID.randomUUID(), "c-u"));

    Refund refund = stored.get();
    assertThat(refund.getStatus()).isEqualTo(Refund.Status.WAITING_PROVIDER_CONFIRMATION);
    assertThat(refund.getAttemptCount()).isEqualTo(1);
    assertThat(refund.getNextRetryAt()).isEqualTo(NOW.plusSeconds(45));

    service.reconcileUnknownRefund(refund.getId());
    verify(provider, never()).queryRefund(any());

    clock.advance(Duration.ofSeconds(45));
    when(provider.queryRefund(refund))
        .thenReturn(ProviderRefundResult.retryableFailure("BUSY", "Provider busy", "2"));
    service.reconcileUnknownRefund(refund.getId());

    assertThat(refund.getStatus()).isEqualTo(Refund.Status.PENDING);
    assertThat(refund.getAttemptCount()).isEqualTo(2);
    assertThat(refund.getNextRetryAt()).isEqualTo(NOW.plusSeconds(105));

    service.retryPendingRefund(refund.getId());
    verify(provider, times(1)).refund(any());

    clock.advance(Duration.ofSeconds(60));
    when(provider.refund(any()))
        .thenReturn(ProviderRefundResult.retryableFailure("BUSY", "Still busy", "2"));
    service.retryPendingRefund(refund.getId());

    assertThat(refund.getStatus()).isEqualTo(Refund.Status.FAILED);
    assertThat(refund.getAttemptCount()).isEqualTo(3);
    assertThat(refund.getNextRetryAt()).isNull();

    ArgumentCaptor<OutboxMessage> captor = ArgumentCaptor.forClass(OutboxMessage.class);
    verify(outboxWriter, times(3)).write(captor.capture());
    assertThat(captor.getAllValues().get(0).eventType()).isEqualTo("REFUND_STATUS_UNKNOWN");
    RefundStatusUnknownPayload unknownPayload =
        (RefundStatusUnknownPayload) captor.getAllValues().get(0).payload();
    assertThat(unknownPayload.sourceType()).isEqualTo("ORGANIZER_REFUND");
    assertThat(unknownPayload.nextQueryAt()).isEqualTo(NOW.plusSeconds(45));

    assertThat(captor.getAllValues().get(1).eventType()).isEqualTo("REFUND_RETRY_SCHEDULED");
    RefundRetryScheduledPayload retryPayload =
        (RefundRetryScheduledPayload) captor.getAllValues().get(1).payload();
    assertThat(retryPayload.attemptCount()).isEqualTo(2);
    assertThat(retryPayload.nextRetryAt()).isEqualTo(NOW.plusSeconds(105));

    assertThat(captor.getAllValues().get(2).eventType()).isEqualTo("REFUND_FAILED");
    RefundFailedPayload failedPayload =
        (RefundFailedPayload) captor.getAllValues().get(2).payload();
    assertThat(failedPayload.attemptCount()).isEqualTo(3);
  }

  @Test
  void reconcileUnknownRefundMarksSucceededAndMarksFailedWhenAttemptsExhausted() {
    UUID successRefundId = UUID.randomUUID();
    Refund waitingSuccess =
        Refund.builder()
            .id(successRefundId)
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .orgId(ORG_ID)
            .refundRequestId(REQUEST_ID)
            .refundBatchId(BATCH_ID)
            .sourceType(Refund.SourceType.ORGANIZER_CANCELLATION)
            .provider(PaymentMethod.Provider.ZALOPAY)
            .refundAmount(250_000L)
            .currency("VND")
            .gatewayFeeRateBp(100)
            .feeConfigVersion("finance-v1")
            .gatewayFeeAmount(2_500L)
            .netRefundAmount(247_500L)
            .status(Refund.Status.WAITING_PROVIDER_CONFIRMATION)
            .idempotencyKey("key-ok")
            .reasonType("SESSION_CANCELLED")
            .attemptCount(1)
            .maxAttempts(3)
            .nextRetryAt(NOW)
            .build();
    when(refundRepository.findByIdForUpdate(successRefundId))
        .thenReturn(Optional.of(waitingSuccess));
    when(refundRepository.saveAndFlush(waitingSuccess)).thenReturn(waitingSuccess);
    when(refundRepository.save(waitingSuccess)).thenReturn(waitingSuccess);
    when(provider.queryRefund(waitingSuccess))
        .thenReturn(ProviderRefundResult.success("zp-rf-reconciled", "1"));

    service.reconcileUnknownRefund(successRefundId);

    assertThat(waitingSuccess.getStatus()).isEqualTo(Refund.Status.SUCCESS);
    assertThat(waitingSuccess.getProviderRefundId()).isEqualTo("zp-rf-reconciled");
    assertThat(waitingSuccess.getAttemptCount()).isEqualTo(2);
    assertThat(waitingSuccess.getNextRetryAt()).isNull();

    UUID exhaustedRefundId = UUID.randomUUID();
    Refund waitingExhausted =
        Refund.builder()
            .id(exhaustedRefundId)
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .orgId(ORG_ID)
            .refundRequestId(REQUEST_ID)
            .refundBatchId(BATCH_ID)
            .sourceType(Refund.SourceType.ORGANIZER_CANCELLATION)
            .provider(PaymentMethod.Provider.ZALOPAY)
            .refundAmount(250_000L)
            .currency("VND")
            .gatewayFeeRateBp(100)
            .feeConfigVersion("finance-v1")
            .gatewayFeeAmount(2_500L)
            .netRefundAmount(247_500L)
            .status(Refund.Status.WAITING_PROVIDER_CONFIRMATION)
            .idempotencyKey("key-exhausted")
            .reasonType("SESSION_CANCELLED")
            .attemptCount(2)
            .maxAttempts(3)
            .nextRetryAt(NOW)
            .build();
    when(refundRepository.findByIdForUpdate(exhaustedRefundId))
        .thenReturn(Optional.of(waitingExhausted));
    when(refundRepository.saveAndFlush(waitingExhausted)).thenReturn(waitingExhausted);
    when(refundRepository.save(waitingExhausted)).thenReturn(waitingExhausted);
    when(provider.queryRefund(waitingExhausted))
        .thenReturn(ProviderRefundResult.unknown("PROCESSING", "Still processing"));

    service.reconcileUnknownRefund(exhaustedRefundId);

    assertThat(waitingExhausted.getStatus()).isEqualTo(Refund.Status.FAILED);
    assertThat(waitingExhausted.getAttemptCount()).isEqualTo(3);
    assertThat(waitingExhausted.getLastErrorCode()).isEqualTo("REFUND_STATUS_QUERY_EXHAUSTED");

    ArgumentCaptor<OutboxMessage> captor = ArgumentCaptor.forClass(OutboxMessage.class);
    verify(outboxWriter, times(2)).write(captor.capture());
    assertThat(captor.getAllValues().get(0).eventType()).isEqualTo("REFUND_SUCCEEDED");
    assertThat(captor.getAllValues().get(1).eventType()).isEqualTo("REFUND_FAILED");
    RefundFailedPayload exhaustedPayload =
        (RefundFailedPayload) captor.getAllValues().get(1).payload();
    assertThat(exhaustedPayload.errorCode()).isEqualTo("REFUND_STATUS_QUERY_EXHAUSTED");
  }

  @Test
  void
      organizerManualRetryAfterLocalValidationFailureRefreshesAmountAndSupersedesFailedBuyerRefund() {
    UUID existingRefundId = UUID.randomUUID();
    PaymentTransaction tx = succeededTransaction(1_000_000L);
    Refund existingLocalFailed =
        Refund.builder()
            .id(existingRefundId)
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .orgId(ORG_ID)
            .refundRequestId(REQUEST_ID)
            .refundBatchId(BATCH_ID)
            .sourceType(Refund.SourceType.ORGANIZER_CANCELLATION)
            .provider(PaymentMethod.Provider.ZALOPAY)
            .refundAmount(1_000_000L)
            .currency("VND")
            .gatewayFeeRateBp(100)
            .feeConfigVersion("finance-v0")
            .gatewayFeeAmount(10_000L)
            .netRefundAmount(990_000L)
            .status(Refund.Status.FAILED)
            .idempotencyKey(REQUEST_ID + ":" + ORDER_ID)
            .reasonType("SESSION_CANCELLED")
            .attemptCount(1)
            .maxAttempts(3)
            .lastErrorCode("REFUND_LIMIT_EXCEEDED")
            .lastErrorMessage("Exceeded")
            .createdAt(NOW.minusSeconds(300))
            .build();
    Refund failedBuyerRefund =
        Refund.builder()
            .id(UUID.randomUUID())
            .transactionId(TX_ID)
            .orderId(ORDER_ID)
            .orderCancellationId(CANCELLATION_ID)
            .sourceType(Refund.SourceType.BUYER_ORDER_CANCELLATION)
            .status(Refund.Status.FAILED)
            .nextRetryAt(NOW)
            .build();

    when(refundRepository.findByIdempotencyKey(REQUEST_ID + ":" + ORDER_ID))
        .thenReturn(Optional.of(existingLocalFailed));
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(tx));
    when(refundRepository.findByIdForUpdate(existingRefundId))
        .thenReturn(Optional.of(existingLocalFailed));
    when(refundRepository.sumRefundedByTransaction(eq(TX_ID), eq(ACTIVE_STATUSES)))
        .thenReturn(700_000L);
    when(refundRepository.findByOrderIdAndSourceTypeAndStatus(
            ORDER_ID, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED))
        .thenReturn(List.of(failedBuyerRefund));
    when(refundRepository.saveAndFlush(existingLocalFailed)).thenReturn(existingLocalFailed);
    when(transactionRepository.findById(TX_ID)).thenReturn(Optional.of(tx));
    when(provider.refund(any(ProviderRefundRequest.class)))
        .thenReturn(ProviderRefundResult.success("zp-rf-refreshed", "1"));

    service.handleRefundRequested(organizerRequest(300_000L), envelope(UUID.randomUUID(), "c-ref"));

    assertThat(existingLocalFailed.getRefundAmount()).isEqualTo(300_000L);
    assertThat(existingLocalFailed.getGatewayFeeAmount()).isEqualTo(3_000L);
    assertThat(existingLocalFailed.getNetRefundAmount()).isEqualTo(297_000L);
    assertThat(existingLocalFailed.getFeeConfigVersion()).isEqualTo("finance-v1");
    assertThat(existingLocalFailed.getStatus()).isEqualTo(Refund.Status.SUCCESS);
    assertThat(failedBuyerRefund.getStatus()).isEqualTo(Refund.Status.SUPERSEDED);
    assertThat(failedBuyerRefund.getSupersededByRefundId()).isEqualTo(existingRefundId);

    ArgumentCaptor<OutboxMessage> captor = ArgumentCaptor.forClass(OutboxMessage.class);
    verify(outboxWriter, times(2)).write(captor.capture());
    assertThat(captor.getAllValues().get(0).eventType()).isEqualTo("REFUND_SUPERSEDED");
    assertThat(captor.getAllValues().get(1).eventType()).isEqualTo("REFUND_SUCCEEDED");
    RefundSucceededPayload succeeded =
        (RefundSucceededPayload) captor.getAllValues().get(1).payload();
    assertThat(succeeded.refundAmount()).isEqualTo(300_000L);
    assertThat(succeeded.gatewayFeeAmount()).isEqualTo(3_000L);
  }

  @Test
  void rejectsMissingNullTransactionIdAndNonSucceededFallbackAndOrderMismatch() {
    OrderRefundRequestedPayload nullTxRequest =
        new OrderRefundRequestedPayload(
            ORDER_ID.toString(),
            EVENT_ID.toString(),
            ORG_ID.toString(),
            SESSION_ID.toString(),
            BUYER_ID.toString(),
            null,
            CANCELLATION_ID.toString(),
            null,
            null,
            "BUYER_CANCELLATION",
            "BUYER_CANCELLED",
            500_000L,
            "VND",
            "buyer-cancel:missing-tx",
            "finance-v1",
            NOW);
    when(refundRepository.findByIdempotencyKey("buyer-cancel:missing-tx"))
        .thenReturn(Optional.empty());
    when(transactionRepository.findByOrderIdOrderByCreatedAtDesc(ORDER_ID)).thenReturn(List.of());

    service.handleRefundRequested(nullTxRequest, envelope(UUID.randomUUID(), "c-missing"));

    OutboxMessage missingMsg = captureSingleOutbox();
    assertThat(missingMsg.eventType()).isEqualTo("REFUND_FAILED");
    RefundFailedPayload missingPayload = (RefundFailedPayload) missingMsg.payload();
    assertThat(missingPayload.errorCode()).isEqualTo("PAYMENT_TRANSACTION_NOT_FOUND");
    assertThat(missingPayload.paymentTransactionId()).isEqualTo(new UUID(0L, 0L));

    PaymentTransaction failedTx =
        PaymentTransaction.builder()
            .id(TX_ID)
            .orderId(ORDER_ID)
            .buyerAccountId(BUYER_ID)
            .methodCode("ZALOPAY")
            .provider(PaymentMethod.Provider.ZALOPAY)
            .amount(500_000L)
            .gatewayFeeRateBp(200)
            .feeConfigVersion("finance-v1")
            .gatewayFeeAmount(10_000L)
            .netAmount(490_000L)
            .currency("VND")
            .status(PaymentTransaction.Status.FAILED)
            .createdAt(NOW.minusSeconds(600))
            .build();
    AtomicReference<Refund> stored = new AtomicReference<>();
    stubSingleRefundPersistence(stored);
    when(transactionRepository.findByOrderIdOrderByCreatedAtDesc(ORDER_ID))
        .thenReturn(List.of(failedTx));
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(failedTx));

    service.handleRefundRequested(nullTxRequest, envelope(UUID.randomUUID(), "c-not-ok"));

    assertThat(stored.get().getStatus()).isEqualTo(Refund.Status.FAILED);
    assertThat(stored.get().getLastErrorCode()).isEqualTo("PAYMENT_TRANSACTION_NOT_SUCCEEDED");

    PaymentTransaction foreignTx =
        PaymentTransaction.builder()
            .id(TX_ID)
            .orderId(UUID.randomUUID())
            .buyerAccountId(BUYER_ID)
            .methodCode("ZALOPAY")
            .provider(PaymentMethod.Provider.ZALOPAY)
            .amount(1_000_000L)
            .gatewayFeeRateBp(200)
            .feeConfigVersion("finance-v1")
            .gatewayFeeAmount(20_000L)
            .netAmount(980_000L)
            .currency("VND")
            .status(PaymentTransaction.Status.SUCCESS)
            .createdAt(NOW.minusSeconds(600))
            .build();
    when(refundRepository.findByIdempotencyKey("buyer-cancel:" + CANCELLATION_ID))
        .thenReturn(Optional.empty());
    when(transactionRepository.findByIdForUpdate(TX_ID)).thenReturn(Optional.of(foreignTx));

    service.handleRefundRequested(
        buyerRequest(500_000L), envelope(UUID.randomUUID(), "c-mismatch"));

    assertThat(stored.get().getStatus()).isEqualTo(Refund.Status.FAILED);
    assertThat(stored.get().getLastErrorCode()).isEqualTo("PAYMENT_TRANSACTION_ORDER_MISMATCH");
    verify(provider, never()).refund(any());
  }

  @Test
  void workerSweepsUnknownAndPendingRefundsIndependently() {
    Refund unknown1 = Refund.builder().id(UUID.randomUUID()).build();
    Refund unknown2 = Refund.builder().id(UUID.randomUUID()).build();
    Refund pending1 = Refund.builder().id(UUID.randomUUID()).build();

    RefundRepository workerRepo = mock(RefundRepository.class);
    PaymentRefundService refundService = mock(PaymentRefundService.class);
    when(workerRepo.findByStatusAndNextRetryAtLessThanEqual(
            Refund.Status.WAITING_PROVIDER_CONFIRMATION, NOW))
        .thenReturn(List.of(unknown1, unknown2));
    when(workerRepo.findByStatusAndNextRetryAtLessThanEqual(Refund.Status.PENDING, NOW))
        .thenReturn(List.of(pending1));
    doThrow(new RuntimeException("transient"))
        .when(refundService)
        .reconcileUnknownRefund(unknown1.getId());

    RefundReconcileAndRetryWorker worker =
        new RefundReconcileAndRetryWorker(
            workerRepo, refundService, Clock.fixed(NOW, ZoneOffset.UTC));
    worker.processDueRefunds();

    verify(refundService).reconcileUnknownRefund(unknown1.getId());
    verify(refundService).reconcileUnknownRefund(unknown2.getId());
    verify(refundService).retryPendingRefund(pending1.getId());
  }

  private void stubSingleRefundPersistence(AtomicReference<Refund> stored) {
    when(refundRepository.saveAndFlush(any(Refund.class)))
        .thenAnswer(
            inv -> {
              Refund r = inv.getArgument(0);
              if (r.getId() == null) {
                r.setId(UUID.randomUUID());
              }
              if (r.getCreatedAt() == null) {
                r.setCreatedAt(NOW);
              }
              stored.set(r);
              return r;
            });
    when(refundRepository.save(any(Refund.class)))
        .thenAnswer(
            inv -> {
              Refund r = inv.getArgument(0);
              if (stored.get() != null && r.getId().equals(stored.get().getId())) {
                stored.set(r);
              }
              return r;
            });
    when(refundRepository.findById(any(UUID.class)))
        .thenAnswer(
            inv -> {
              UUID id = inv.getArgument(0);
              Refund r = stored.get();
              return r != null && id.equals(r.getId()) ? Optional.of(r) : Optional.empty();
            });
    when(refundRepository.findByIdForUpdate(any(UUID.class)))
        .thenAnswer(
            inv -> {
              UUID id = inv.getArgument(0);
              Refund r = stored.get();
              return r != null && id.equals(r.getId()) ? Optional.of(r) : Optional.empty();
            });
  }

  private OutboxMessage captureSingleOutbox() {
    ArgumentCaptor<OutboxMessage> captor = ArgumentCaptor.forClass(OutboxMessage.class);
    verify(outboxWriter, times(1)).write(captor.capture());
    return captor.getValue();
  }

  private static PaymentTransaction succeededTransaction(long amount) {
    return PaymentTransaction.builder()
        .id(TX_ID)
        .orderId(ORDER_ID)
        .buyerAccountId(BUYER_ID)
        .methodCode("ZALOPAY")
        .provider(PaymentMethod.Provider.ZALOPAY)
        .amount(amount)
        .gatewayFeeRateBp(200)
        .feeConfigVersion("finance-v1")
        .gatewayFeeAmount(20_000L)
        .netAmount(amount - 20_000L)
        .currency("VND")
        .status(PaymentTransaction.Status.SUCCESS)
        .providerTransId("zp-trans-123")
        .paidAt(NOW.minusSeconds(600))
        .createdAt(NOW.minusSeconds(900))
        .build();
  }

  private static OrderRefundRequestedPayload buyerRequest(long amount) {
    return new OrderRefundRequestedPayload(
        ORDER_ID.toString(),
        EVENT_ID.toString(),
        ORG_ID.toString(),
        SESSION_ID.toString(),
        BUYER_ID.toString(),
        TX_ID.toString(),
        CANCELLATION_ID.toString(),
        null,
        null,
        "BUYER_CANCELLATION",
        "BUYER_CANCELLED",
        amount,
        "VND",
        "buyer-cancel:" + CANCELLATION_ID,
        "finance-v1",
        NOW);
  }

  private static OrderRefundRequestedPayload organizerRequest(long amount) {
    return new OrderRefundRequestedPayload(
        ORDER_ID.toString(),
        EVENT_ID.toString(),
        ORG_ID.toString(),
        SESSION_ID.toString(),
        BUYER_ID.toString(),
        TX_ID.toString(),
        null,
        REQUEST_ID.toString(),
        BATCH_ID.toString(),
        "ORGANIZER_REFUND",
        "SESSION_CANCELLED",
        amount,
        "VND",
        REQUEST_ID + ":" + ORDER_ID,
        "finance-v1",
        NOW);
  }

  private static EventEnvelope envelope(UUID eventId, String correlationId) {
    return new EventEnvelope(
        eventId, "ORDER_REFUND_REQUESTED", 1, NOW, "booking-service", correlationId, null, null);
  }

  private static final class MutableClock extends Clock {
    private Instant current;

    private MutableClock(Instant initial) {
      this.current = initial;
    }

    private void advance(Duration duration) {
      this.current = this.current.plus(duration);
    }

    @Override
    public ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public Clock withZone(ZoneId zone) {
      return this;
    }

    @Override
    public Instant instant() {
      return current;
    }
  }
}
