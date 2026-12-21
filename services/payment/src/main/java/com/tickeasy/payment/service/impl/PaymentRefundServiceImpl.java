package com.tickeasy.payment.service.impl;

import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.payment.config.PaymentFeeProperties;
import com.tickeasy.payment.config.PaymentRefundProperties;
import com.tickeasy.payment.event.producer.PaymentEventProducer;
import com.tickeasy.payment.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.payment.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.provider.PaymentProvider;
import com.tickeasy.payment.provider.PaymentProviderRegistry;
import com.tickeasy.payment.provider.ProviderRefundRequest;
import com.tickeasy.payment.provider.ProviderRefundResult;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.repository.RefundRepository;
import com.tickeasy.payment.service.PaymentRefundService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
public class PaymentRefundServiceImpl implements PaymentRefundService {

  private static final BigDecimal BASIS_POINTS = BigDecimal.valueOf(10_000);
  private static final int MAX_PROVIDER_REFUND_ID_LENGTH = 100;
  private static final int MAX_ERROR_CODE_LENGTH = 100;
  private static final int MAX_ERROR_MESSAGE_LENGTH = 500;
  private static final UUID UNKNOWN_TRANSACTION_ID = new UUID(0L, 0L);
  private static final Duration MIN_CLAIM_LEASE = Duration.ofSeconds(1);
  private static final Set<String> LOCAL_VALIDATION_ERROR_CODES =
      Set.of(
          "PAYMENT_TRANSACTION_ORDER_MISMATCH",
          "PAYMENT_TRANSACTION_NOT_SUCCEEDED",
          "INVALID_REFUND_AMOUNT",
          "REFUND_LIMIT_EXCEEDED");
  private static final List<Refund.Status> ACTIVE_OR_SUCCEEDED_STATUSES =
      List.of(
          Refund.Status.PENDING,
          Refund.Status.WAITING_PROVIDER_CONFIRMATION,
          Refund.Status.SUCCESS);

  private record ClaimedRefund(
      Refund refund, PaymentTransaction transaction, int expectedAttemptCount) {}

  private final RefundRepository refundRepository;
  private final PaymentTransactionRepository transactionRepository;
  private final PaymentProviderRegistry providerRegistry;
  private final PaymentEventProducer eventProducer;
  private final PaymentFeeProperties feeProperties;
  private final PaymentRefundProperties refundProperties;
  private final Clock clock;
  private final TransactionTemplate transactionTemplate;

  public PaymentRefundServiceImpl(
      RefundRepository refundRepository,
      PaymentTransactionRepository transactionRepository,
      PaymentProviderRegistry providerRegistry,
      PaymentEventProducer eventProducer,
      PaymentFeeProperties feeProperties,
      PaymentRefundProperties refundProperties,
      Clock clock,
      PlatformTransactionManager transactionManager) {
    this.refundRepository = refundRepository;
    this.transactionRepository = transactionRepository;
    this.providerRegistry = providerRegistry;
    this.eventProducer = eventProducer;
    this.feeProperties = feeProperties;
    this.refundProperties = refundProperties;
    this.clock = clock;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  @Override
  @Transactional
  public UUID prepareRefundRequest(OrderRefundRequestedPayload payload, EventEnvelope envelope) {
    Instant now = Instant.now(clock);
    String correlationId = envelope != null ? envelope.correlationId() : null;
    String causationId =
        envelope != null && envelope.eventId() != null ? envelope.eventId().toString() : null;

    UUID orderId = UUID.fromString(payload.orderId());
    UUID catalogEventId = UUID.fromString(payload.catalogEventId());
    UUID orgId = UUID.fromString(payload.orgId());
    UUID sessionId = UUID.fromString(payload.sessionId());
    UUID paymentTransactionId = parseUuid(payload.paymentTransactionId());
    UUID orderCancellationId = parseUuid(payload.orderCancellationId());
    UUID refundRequestId = parseUuid(payload.refundRequestId());
    UUID refundBatchId = parseUuid(payload.refundBatchId());
    Refund.SourceType sourceType =
        PaymentEventProducer.fromContractSourceType(payload.sourceType());

    Optional<Refund> existingOpt = refundRepository.findByIdempotencyKey(payload.idempotencyKey());
    if (existingOpt.isPresent()) {
      return handleExistingRefund(
          existingOpt.get(),
          payload,
          sourceType,
          orderId,
          refundRequestId,
          now,
          correlationId,
          causationId);
    }

    Optional<PaymentTransaction> txOpt = lockPaymentTransaction(paymentTransactionId, orderId);
    if (txOpt.isEmpty()) {
      UUID reportedTxId =
          paymentTransactionId != null ? paymentTransactionId : UNKNOWN_TRANSACTION_ID;
      log.warn("No payment transaction found for refund request of order {}", orderId);
      eventProducer.publishRefundFailedRaw(
          UUID.randomUUID(),
          reportedTxId,
          orderId,
          orderCancellationId,
          refundRequestId,
          refundBatchId,
          payload.sourceType(),
          payload.reasonType(),
          1,
          "PAYMENT_TRANSACTION_NOT_FOUND",
          "Payment transaction not found for order " + orderId,
          now,
          correlationId,
          causationId);
      return null;
    }

    Optional<Refund> recheckedExisting =
        refundRepository.findByIdempotencyKey(payload.idempotencyKey());
    if (recheckedExisting.isPresent()) {
      return handleExistingRefund(
          recheckedExisting.get(),
          payload,
          sourceType,
          orderId,
          refundRequestId,
          now,
          correlationId,
          causationId);
    }

    PaymentTransaction transaction = txOpt.get();
    long refundAmount = payload.refundAmount();
    int feeRateBp = feeProperties.gatewayRefundFeeRateBp();
    long gatewayFeeAmount = gatewayFee(refundAmount, feeRateBp);
    long netRefundAmount = Math.max(0L, refundAmount - gatewayFeeAmount);
    String feeConfigVersion =
        hasText(payload.feeConfigVersion())
            ? payload.feeConfigVersion()
            : feeProperties.feeConfigVersion();

    String validationErrorCode = validateTransactionAndCap(transaction, orderId, refundAmount);
    if (validationErrorCode != null) {
      String message = validationMessage(validationErrorCode, transaction, orderId, refundAmount);
      Refund failedRefund =
          Refund.builder()
              .transactionId(transaction.getId())
              .orderId(orderId)
              .eventId(catalogEventId)
              .sessionId(sessionId)
              .orgId(orgId)
              .orderCancellationId(orderCancellationId)
              .refundRequestId(refundRequestId)
              .refundBatchId(refundBatchId)
              .sourceType(sourceType)
              .provider(transaction.getProvider())
              .refundAmount(refundAmount)
              .currency(payload.currency())
              .gatewayFeeRateBp(feeRateBp)
              .feeConfigVersion(feeConfigVersion)
              .gatewayFeeAmount(gatewayFeeAmount)
              .netRefundAmount(netRefundAmount)
              .status(Refund.Status.FAILED)
              .idempotencyKey(payload.idempotencyKey())
              .reasonType(payload.reasonType())
              .reason(payload.reasonType())
              .attemptCount(1)
              .maxAttempts(refundProperties.maxAttempts())
              .lastAttemptAt(now)
              .lastErrorCode(truncate(validationErrorCode, MAX_ERROR_CODE_LENGTH))
              .lastErrorMessage(truncate(message, MAX_ERROR_MESSAGE_LENGTH))
              .build();
      failedRefund = refundRepository.saveAndFlush(failedRefund);
      eventProducer.publishRefundFailed(failedRefund, now, correlationId, causationId);
      log.warn(
          "Rejected refund {} for order {} ({}): {}",
          failedRefund.getId(),
          orderId,
          validationErrorCode,
          message);
      return null;
    }

    Refund newRefund =
        Refund.builder()
            .transactionId(transaction.getId())
            .orderId(orderId)
            .eventId(catalogEventId)
            .sessionId(sessionId)
            .orgId(orgId)
            .orderCancellationId(orderCancellationId)
            .refundRequestId(refundRequestId)
            .refundBatchId(refundBatchId)
            .sourceType(sourceType)
            .provider(transaction.getProvider())
            .refundAmount(refundAmount)
            .currency(payload.currency())
            .gatewayFeeRateBp(feeRateBp)
            .feeConfigVersion(feeConfigVersion)
            .gatewayFeeAmount(gatewayFeeAmount)
            .netRefundAmount(netRefundAmount)
            .status(Refund.Status.PENDING)
            .idempotencyKey(payload.idempotencyKey())
            .reasonType(payload.reasonType())
            .reason(payload.reasonType())
            .attemptCount(0)
            .maxAttempts(refundProperties.maxAttempts())
            .nextRetryAt(now.plus(refundProperties.initialRetryDelay()))
            .build();
    Refund savedRefund = refundRepository.saveAndFlush(newRefund);

    if (sourceType == Refund.SourceType.ORGANIZER_CANCELLATION) {
      supersedeFailedBuyerRefunds(
          orderId, savedRefund.getId(), refundRequestId, now, correlationId, causationId);
    }

    return savedRefund.getId();
  }

  @Override
  @Transactional
  public UUID prepareLatePaymentRefund(OrderAutoRefundRequestedPayload payload) {
    UUID orderId = UUID.fromString(payload.orderId());
    UUID paymentTransactionId = UUID.fromString(payload.paymentTransactionId());
    if (refundRepository.findByIdempotencyKey(payload.idempotencyKey()).isPresent()) {
      log.info("Late payment refund {} already exists", payload.idempotencyKey());
      return null;
    }
    PaymentTransaction transaction =
        transactionRepository.findByIdForUpdate(paymentTransactionId).orElse(null);
    if (transaction == null) {
      log.error(
          "Late payment of order {} cannot be refunded: transaction {} not found",
          orderId,
          paymentTransactionId);
      return null;
    }
    if (refundRepository.findByIdempotencyKey(payload.idempotencyKey()).isPresent()) {
      return null;
    }

    Instant now = Instant.now(clock);
    long refundAmount = payload.refundAmount();
    int feeRateBp = feeProperties.gatewayRefundFeeRateBp();
    long gatewayFeeAmount = gatewayFee(refundAmount, feeRateBp);
    Refund refund =
        Refund.builder()
            .transactionId(transaction.getId())
            .orderId(orderId)
            .eventId(UUID.fromString(payload.catalogEventId()))
            .sessionId(UUID.fromString(payload.sessionId()))
            .orgId(UUID.fromString(payload.orgId()))
            .sourceType(Refund.SourceType.LATE_PAYMENT_RECOVERY)
            .provider(transaction.getProvider())
            .refundAmount(refundAmount)
            .currency(payload.currency())
            .gatewayFeeRateBp(feeRateBp)
            .feeConfigVersion(feeProperties.feeConfigVersion())
            .gatewayFeeAmount(gatewayFeeAmount)
            .netRefundAmount(Math.max(0L, refundAmount - gatewayFeeAmount))
            .idempotencyKey(payload.idempotencyKey())
            .reasonType(payload.reasonType())
            .reason(payload.reasonType())
            .maxAttempts(refundProperties.maxAttempts())
            .build();

    String validationErrorCode = validateTransactionAndCap(transaction, orderId, refundAmount);
    if (validationErrorCode != null) {
      String message = validationMessage(validationErrorCode, transaction, orderId, refundAmount);
      refund.setStatus(Refund.Status.FAILED);
      refund.setAttemptCount(1);
      refund.setLastAttemptAt(now);
      refund.setLastErrorCode(truncate(validationErrorCode, MAX_ERROR_CODE_LENGTH));
      refund.setLastErrorMessage(truncate(message, MAX_ERROR_MESSAGE_LENGTH));
      refundRepository.saveAndFlush(refund);
      log.error("Late payment of order {} cannot be refunded: {}", orderId, message);
      return null;
    }

    refund.setStatus(Refund.Status.PENDING);
    refund.setNextRetryAt(now.plus(refundProperties.initialRetryDelay()));
    return refundRepository.saveAndFlush(refund).getId();
  }

  @Override
  public void executeRefundAttempt(UUID refundId, String correlationId, String causationId) {
    executeRefundAttemptInternal(refundId, correlationId, causationId, false);
  }

  @Override
  public void handleRefundRequested(OrderRefundRequestedPayload payload, EventEnvelope envelope) {
    UUID refundId = transactionTemplate.execute(status -> prepareRefundRequest(payload, envelope));
    if (refundId != null) {
      String correlationId = envelope != null ? envelope.correlationId() : null;
      String causationId =
          envelope != null && envelope.eventId() != null ? envelope.eventId().toString() : null;
      executeRefundAttempt(refundId, correlationId, causationId);
    }
  }

  @Override
  public void reconcileUnknownRefund(UUID refundId) {
    ClaimedRefund claimed =
        transactionTemplate.execute(
            status -> {
              Refund locked = refundRepository.findByIdForUpdate(refundId).orElse(null);
              if (locked == null
                  || locked.getStatus() != Refund.Status.WAITING_PROVIDER_CONFIRMATION) {
                return null;
              }
              Instant now = Instant.now(clock);
              if (locked.getNextRetryAt() != null && locked.getNextRetryAt().isAfter(now)) {
                return null;
              }
              locked.setNextRetryAt(now.plus(claimLeaseDuration()));
              Refund saved = refundRepository.saveAndFlush(locked);
              return new ClaimedRefund(saved, null, saved.getAttemptCount());
            });
    if (claimed == null) {
      return;
    }

    ProviderRefundResult result = callProviderQuery(claimed.refund());

    transactionTemplate.executeWithoutResult(
        status -> {
          Refund locked = refundRepository.findByIdForUpdate(refundId).orElse(null);
          if (locked == null
              || locked.getStatus() != Refund.Status.WAITING_PROVIDER_CONFIRMATION
              || locked.getAttemptCount() != claimed.expectedAttemptCount()) {
            return;
          }
          Instant now = Instant.now(clock);
          locked.setAttemptCount(locked.getAttemptCount() + 1);
          locked.setLastAttemptAt(now);
          applyReconcileOutcome(locked, result, now);
        });
  }

  @Override
  public void retryPendingRefund(UUID refundId) {
    executeRefundAttemptInternal(refundId, null, null, true);
  }

  private void executeRefundAttemptInternal(
      UUID refundId, String correlationId, String causationId, boolean requireDue) {
    ClaimedRefund claimed =
        transactionTemplate.execute(
            status -> {
              Refund locked = refundRepository.findByIdForUpdate(refundId).orElse(null);
              if (locked == null || locked.getStatus() != Refund.Status.PENDING) {
                return null;
              }
              Instant now = Instant.now(clock);
              if (requireDue
                  && (locked.getNextRetryAt() == null || locked.getNextRetryAt().isAfter(now))) {
                return null;
              }
              PaymentTransaction tx =
                  transactionRepository.findById(locked.getTransactionId()).orElse(null);
              if (tx == null) {
                locked.setAttemptCount(locked.getAttemptCount() + 1);
                locked.setLastAttemptAt(now);
                markFailed(
                    locked,
                    "PAYMENT_TRANSACTION_NOT_FOUND",
                    "Payment transaction no longer exists",
                    now,
                    correlationId,
                    causationId);
                return null;
              }
              locked.setNextRetryAt(now.plus(claimLeaseDuration()));
              Refund saved = refundRepository.saveAndFlush(locked);
              return new ClaimedRefund(saved, tx, saved.getAttemptCount());
            });
    if (claimed == null) {
      return;
    }

    ProviderRefundResult result = callProviderRefund(claimed.refund(), claimed.transaction());

    transactionTemplate.executeWithoutResult(
        status -> {
          Refund locked = refundRepository.findByIdForUpdate(refundId).orElse(null);
          if (locked == null
              || locked.getStatus() != Refund.Status.PENDING
              || locked.getAttemptCount() != claimed.expectedAttemptCount()) {
            return;
          }
          Instant now = Instant.now(clock);
          locked.setAttemptCount(locked.getAttemptCount() + 1);
          locked.setLastAttemptAt(now);
          applyExecutionOutcome(locked, result, now, correlationId, causationId);
        });
  }

  private Duration claimLeaseDuration() {
    Duration queryDelay = refundProperties.statusQueryDelay();
    Duration retryDelay = refundProperties.initialRetryDelay();
    Duration lease = queryDelay.compareTo(retryDelay) >= 0 ? queryDelay : retryDelay;
    return lease.compareTo(MIN_CLAIM_LEASE) < 0 ? MIN_CLAIM_LEASE : lease;
  }

  private UUID handleExistingRefund(
      Refund existing,
      OrderRefundRequestedPayload payload,
      Refund.SourceType sourceType,
      UUID orderId,
      UUID refundRequestId,
      Instant now,
      String correlationId,
      String causationId) {
    if (existing.getStatus() == Refund.Status.FAILED
        && sourceType == Refund.SourceType.ORGANIZER_CANCELLATION) {
      Optional<PaymentTransaction> txOpt =
          transactionRepository.findByIdForUpdate(existing.getTransactionId());
      if (txOpt.isEmpty()) {
        eventProducer.publishRefundFailed(existing, now, correlationId, causationId);
        return null;
      }
      Refund lockedExisting = refundRepository.findByIdForUpdate(existing.getId()).orElse(existing);
      if (lockedExisting.getStatus() != Refund.Status.FAILED) {
        log.info(
            "Ignoring duplicate refund request with idempotencyKey {} (existing id={}, status={})",
            lockedExisting.getIdempotencyKey(),
            lockedExisting.getId(),
            lockedExisting.getStatus());
        return null;
      }

      PaymentTransaction transaction = txOpt.get();
      boolean failedBeforeProvider =
          lockedExisting.getProviderRefundId() == null
              && lockedExisting.getLastErrorCode() != null
              && LOCAL_VALIDATION_ERROR_CODES.contains(lockedExisting.getLastErrorCode());
      long targetAmount =
          failedBeforeProvider ? payload.refundAmount() : lockedExisting.getRefundAmount();
      String errorCode = validateTransactionAndCap(transaction, orderId, targetAmount);
      if (errorCode != null) {
        String message = validationMessage(errorCode, transaction, orderId, targetAmount);
        lockedExisting.setLastErrorCode(truncate(errorCode, MAX_ERROR_CODE_LENGTH));
        lockedExisting.setLastErrorMessage(truncate(message, MAX_ERROR_MESSAGE_LENGTH));
        lockedExisting.setLastAttemptAt(now);
        refundRepository.save(lockedExisting);
        eventProducer.publishRefundFailed(lockedExisting, now, correlationId, causationId);
        return null;
      }

      if (failedBeforeProvider) {
        int feeRateBp = feeProperties.gatewayRefundFeeRateBp();
        long gatewayFeeAmount = gatewayFee(targetAmount, feeRateBp);
        long netRefundAmount = Math.max(0L, targetAmount - gatewayFeeAmount);
        String feeConfigVersion =
            hasText(payload.feeConfigVersion())
                ? payload.feeConfigVersion()
                : feeProperties.feeConfigVersion();
        lockedExisting.setRefundAmount(targetAmount);
        lockedExisting.setGatewayFeeRateBp(feeRateBp);
        lockedExisting.setGatewayFeeAmount(gatewayFeeAmount);
        lockedExisting.setNetRefundAmount(netRefundAmount);
        lockedExisting.setFeeConfigVersion(feeConfigVersion);
      }

      lockedExisting.setStatus(Refund.Status.PENDING);
      lockedExisting.setMaxAttempts(
          Math.max(lockedExisting.getMaxAttempts(), lockedExisting.getAttemptCount() + 1));
      lockedExisting.setNextRetryAt(now.plus(refundProperties.initialRetryDelay()));
      lockedExisting.setLastErrorCode(null);
      lockedExisting.setLastErrorMessage(null);
      refundRepository.saveAndFlush(lockedExisting);

      UUID resolvedRequestId =
          refundRequestId != null ? refundRequestId : lockedExisting.getRefundRequestId();
      supersedeFailedBuyerRefunds(
          orderId, lockedExisting.getId(), resolvedRequestId, now, correlationId, causationId);
      return lockedExisting.getId();
    }
    log.info(
        "Ignoring duplicate refund request with idempotencyKey {} (existing id={}, status={})",
        existing.getIdempotencyKey(),
        existing.getId(),
        existing.getStatus());
    return null;
  }

  private Optional<PaymentTransaction> lockPaymentTransaction(
      UUID paymentTransactionId, UUID orderId) {
    if (paymentTransactionId != null) {
      return transactionRepository.findByIdForUpdate(paymentTransactionId);
    }
    List<PaymentTransaction> transactions =
        transactionRepository.findByOrderIdOrderByCreatedAtDesc(orderId);
    return transactions.stream()
        .filter(tx -> tx.getStatus() == PaymentTransaction.Status.SUCCESS)
        .findFirst()
        .or(() -> transactions.stream().findFirst())
        .flatMap(tx -> transactionRepository.findByIdForUpdate(tx.getId()));
  }

  private String validateTransactionAndCap(
      PaymentTransaction transaction, UUID orderId, long refundAmount) {
    if (!transaction.getOrderId().equals(orderId)) {
      return "PAYMENT_TRANSACTION_ORDER_MISMATCH";
    }
    if (transaction.getStatus() != PaymentTransaction.Status.SUCCESS) {
      return "PAYMENT_TRANSACTION_NOT_SUCCEEDED";
    }
    if (refundAmount <= 0) {
      return "INVALID_REFUND_AMOUNT";
    }
    long activeOrSucceeded =
        refundRepository.sumRefundedByTransaction(
            transaction.getId(), ACTIVE_OR_SUCCEEDED_STATUSES);
    if (activeOrSucceeded + refundAmount > transaction.getAmount()) {
      return "REFUND_LIMIT_EXCEEDED";
    }
    return null;
  }

  private static String validationMessage(
      String errorCode, PaymentTransaction transaction, UUID orderId, long refundAmount) {
    return switch (errorCode) {
      case "PAYMENT_TRANSACTION_ORDER_MISMATCH" ->
          "Transaction " + transaction.getId() + " does not belong to order " + orderId;
      case "PAYMENT_TRANSACTION_NOT_SUCCEEDED" ->
          "Transaction " + transaction.getId() + " is in status " + transaction.getStatus();
      case "INVALID_REFUND_AMOUNT" -> "Refund amount must be positive: " + refundAmount;
      case "REFUND_LIMIT_EXCEEDED" ->
          "Refund amount "
              + refundAmount
              + " exceeds remaining refundable balance on transaction "
              + transaction.getId();
      default -> "Refund validation failed: " + errorCode;
    };
  }

  private void supersedeFailedBuyerRefunds(
      UUID orderId,
      UUID supersededByRefundId,
      UUID refundRequestId,
      Instant now,
      String correlationId,
      String causationId) {
    List<Refund> failedBuyerRefunds =
        refundRepository.findByOrderIdAndSourceTypeAndStatus(
            orderId, Refund.SourceType.BUYER_ORDER_CANCELLATION, Refund.Status.FAILED);
    for (Refund buyerRefund : failedBuyerRefunds) {
      buyerRefund.setStatus(Refund.Status.SUPERSEDED);
      buyerRefund.setSupersededByRefundId(supersededByRefundId);
      buyerRefund.setNextRetryAt(null);
      refundRepository.save(buyerRefund);
      eventProducer.publishRefundSuperseded(
          buyerRefund, supersededByRefundId, refundRequestId, now, correlationId, causationId);
      log.info(
          "Superseded failed buyer refund {} of order {} by organizer refund {}",
          buyerRefund.getId(),
          orderId,
          supersededByRefundId);
    }
  }

  private ProviderRefundResult callProviderRefund(Refund refund, PaymentTransaction transaction) {
    Optional<PaymentProvider> providerOpt = providerRegistry.find(refund.getProvider());
    if (providerOpt.isEmpty()) {
      return ProviderRefundResult.permanentFailure(
          "PAYMENT_PROVIDER_UNSUPPORTED",
          "No provider registered for " + refund.getProvider(),
          "UNSUPPORTED");
    }
    ProviderRefundRequest request =
        new ProviderRefundRequest(
            refund.getId(),
            transaction.getId(),
            refund.getOrderId(),
            transaction.getProviderTransId(),
            refund.getRefundAmount(),
            refund.getCurrency(),
            refund.getIdempotencyKey(),
            "Tickeasy - Hoan tien don hang " + refund.getOrderId(),
            refund.getCreatedAt());
    try {
      return providerOpt.get().refund(request);
    } catch (RuntimeException ex) {
      log.warn(
          "Provider {} threw unexpected exception during refund {}",
          refund.getProvider(),
          refund.getId(),
          ex);
      return ProviderRefundResult.unknown("PROVIDER_CALL_EXCEPTION", ex.getMessage());
    }
  }

  private ProviderRefundResult callProviderQuery(Refund refund) {
    Optional<PaymentProvider> providerOpt = providerRegistry.find(refund.getProvider());
    if (providerOpt.isEmpty()) {
      return ProviderRefundResult.permanentFailure(
          "PAYMENT_PROVIDER_UNSUPPORTED",
          "No provider registered for " + refund.getProvider(),
          "UNSUPPORTED");
    }
    try {
      return providerOpt.get().queryRefund(refund);
    } catch (RuntimeException ex) {
      log.warn(
          "Provider {} threw unexpected exception querying refund {}",
          refund.getProvider(),
          refund.getId(),
          ex);
      return ProviderRefundResult.unknown("PROVIDER_QUERY_EXCEPTION", ex.getMessage());
    }
  }

  private void applyExecutionOutcome(
      Refund refund,
      ProviderRefundResult result,
      Instant now,
      String correlationId,
      String causationId) {
    switch (result.outcome()) {
      case SUCCESS -> markSucceeded(refund, result, now, correlationId, causationId);
      case UNKNOWN -> {
        refund.setStatus(Refund.Status.WAITING_PROVIDER_CONFIRMATION);
        refund.setNextRetryAt(now.plus(refundProperties.statusQueryDelay()));
        refund.setLastErrorCode(truncate(result.providerStatus(), MAX_ERROR_CODE_LENGTH));
        refund.setLastErrorMessage(truncate(result.errorMessage(), MAX_ERROR_MESSAGE_LENGTH));
        refundRepository.save(refund);
        eventProducer.publishRefundStatusUnknown(
            refund, result.providerStatus(), correlationId, causationId);
      }
      case RETRYABLE_FAILURE -> {
        if (refund.getAttemptCount() < refund.getMaxAttempts()) {
          scheduleRetry(
              refund, result.errorCode(), result.errorMessage(), now, correlationId, causationId);
        } else {
          markFailed(
              refund, result.errorCode(), result.errorMessage(), now, correlationId, causationId);
        }
      }
      case PERMANENT_FAILURE ->
          markFailed(
              refund, result.errorCode(), result.errorMessage(), now, correlationId, causationId);
    }
  }

  private void applyReconcileOutcome(Refund refund, ProviderRefundResult result, Instant now) {
    switch (result.outcome()) {
      case SUCCESS -> markSucceeded(refund, result, now, null, null);
      case UNKNOWN -> {
        if (refund.getAttemptCount() >= refund.getMaxAttempts()) {
          markFailed(
              refund,
              "REFUND_STATUS_QUERY_EXHAUSTED",
              firstNonBlank(
                  result.errorMessage(),
                  "Provider refund status remained unknown after maximum attempts"),
              now,
              null,
              null);
        } else {
          refund.setStatus(Refund.Status.WAITING_PROVIDER_CONFIRMATION);
          refund.setNextRetryAt(now.plus(computeBackoff(refund.getAttemptCount())));
          refund.setLastErrorCode(truncate(result.providerStatus(), MAX_ERROR_CODE_LENGTH));
          refund.setLastErrorMessage(truncate(result.errorMessage(), MAX_ERROR_MESSAGE_LENGTH));
          refundRepository.save(refund);
          eventProducer.publishRefundStatusUnknown(refund, result.providerStatus(), null, null);
        }
      }
      case RETRYABLE_FAILURE -> {
        if (refund.getAttemptCount() < refund.getMaxAttempts()) {
          scheduleRetry(refund, result.errorCode(), result.errorMessage(), now, null, null);
        } else {
          markFailed(refund, result.errorCode(), result.errorMessage(), now, null, null);
        }
      }
      case PERMANENT_FAILURE ->
          markFailed(refund, result.errorCode(), result.errorMessage(), now, null, null);
    }
  }

  private void markSucceeded(
      Refund refund,
      ProviderRefundResult result,
      Instant now,
      String correlationId,
      String causationId) {
    refund.setStatus(Refund.Status.SUCCESS);
    refund.setProviderRefundId(truncate(result.providerRefundId(), MAX_PROVIDER_REFUND_ID_LENGTH));
    refund.setCompletedAt(now);
    refund.setNextRetryAt(null);
    refund.setLastErrorCode(null);
    refund.setLastErrorMessage(null);
    refundRepository.save(refund);
    if (refund.getSourceType() == Refund.SourceType.LATE_PAYMENT_RECOVERY) {
      UUID buyerAccountId =
          transactionRepository
              .findById(refund.getTransactionId())
              .map(PaymentTransaction::getBuyerAccountId)
              .orElseThrow(
                  () ->
                      new IllegalStateException(
                          "Transaction of late payment refund " + refund.getId() + " is missing"));
      eventProducer.publishPaymentRefunded(refund, buyerAccountId, correlationId, causationId);
      return;
    }
    eventProducer.publishRefundSucceeded(refund, correlationId, causationId);
  }

  private void scheduleRetry(
      Refund refund,
      String errorCode,
      String errorMessage,
      Instant now,
      String correlationId,
      String causationId) {
    refund.setStatus(Refund.Status.PENDING);
    refund.setNextRetryAt(now.plus(computeBackoff(refund.getAttemptCount())));
    refund.setLastErrorCode(truncate(errorCode, MAX_ERROR_CODE_LENGTH));
    refund.setLastErrorMessage(truncate(errorMessage, MAX_ERROR_MESSAGE_LENGTH));
    refundRepository.save(refund);
    eventProducer.publishRefundRetryScheduled(refund, correlationId, causationId);
  }

  private void markFailed(
      Refund refund,
      String errorCode,
      String errorMessage,
      Instant now,
      String correlationId,
      String causationId) {
    refund.setStatus(Refund.Status.FAILED);
    refund.setNextRetryAt(null);
    refund.setLastErrorCode(truncate(errorCode, MAX_ERROR_CODE_LENGTH));
    refund.setLastErrorMessage(truncate(errorMessage, MAX_ERROR_MESSAGE_LENGTH));
    refundRepository.save(refund);
    if (refund.getSourceType() == Refund.SourceType.LATE_PAYMENT_RECOVERY) {
      // No event reports this; the buyer paid and must be refunded by hand.
      log.error(
          "Late payment refund {} of order {} failed: {}",
          refund.getId(),
          refund.getOrderId(),
          errorCode);
    }
    eventProducer.publishRefundFailed(refund, now, correlationId, causationId);
  }

  private Duration computeBackoff(int attemptCount) {
    Duration initial = refundProperties.initialRetryDelay();
    Duration max = refundProperties.maxRetryDelay();
    Duration delay = initial;
    int doublings = Math.max(0, attemptCount - 1);
    for (int i = 0; i < doublings; i++) {
      if (delay.compareTo(max) >= 0) {
        return max;
      }
      delay = delay.multipliedBy(2);
    }
    return delay.compareTo(max) > 0 ? max : delay;
  }

  private static long gatewayFee(long amount, int rateBp) {
    if (amount <= 0 || rateBp <= 0) {
      return 0L;
    }
    return BigDecimal.valueOf(amount)
        .multiply(BigDecimal.valueOf(rateBp))
        .divide(BASIS_POINTS, 0, RoundingMode.HALF_UP)
        .longValueExact();
  }

  private static UUID parseUuid(String value) {
    return value == null || value.isBlank() ? null : UUID.fromString(value);
  }

  private static boolean hasText(String value) {
    return value != null && !value.isBlank();
  }

  private static String firstNonBlank(String primary, String fallback) {
    return hasText(primary) ? primary : fallback;
  }

  private static String truncate(String value, int maxLength) {
    if (value == null || value.length() <= maxLength) {
      return value;
    }
    return value.substring(0, maxLength);
  }
}
