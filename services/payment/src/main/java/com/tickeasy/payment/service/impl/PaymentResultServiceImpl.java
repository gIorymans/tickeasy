package com.tickeasy.payment.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.payment.config.PaymentSessionProperties;
import com.tickeasy.payment.event.producer.PaymentEventProducer;
import com.tickeasy.payment.model.dto.session.PaymentCallbackResult;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.PaymentWebhook;
import com.tickeasy.payment.provider.PaymentProvider;
import com.tickeasy.payment.provider.PaymentProviderRegistry;
import com.tickeasy.payment.provider.ProviderCallback;
import com.tickeasy.payment.provider.ProviderPaymentResult;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.repository.PaymentWebhookRepository;
import com.tickeasy.payment.service.PaymentResultService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentResultServiceImpl implements PaymentResultService {

  private static final int MAX_FAILURE_REASON_LENGTH = 255;
  private static final int MAX_PROVIDER_EVENT_ID_LENGTH = 100;
  private static final String EXPIRED_REASON = "Payment session expired";

  private final PaymentTransactionRepository transactionRepository;
  private final PaymentWebhookRepository webhookRepository;
  private final PaymentProviderRegistry providerRegistry;
  private final PaymentEventProducer eventProducer;
  private final PaymentSessionProperties sessionProperties;

  @Override
  @Transactional
  public PaymentCallbackResult handleCallback(PaymentMethod.Provider provider, JsonNode payload) {
    PaymentProvider paymentProvider = providerRegistry.require(provider);
    ProviderCallback callback = paymentProvider.verifyCallback(payload);
    ProviderPaymentResult result = callback.result();

    PaymentWebhook webhook =
        PaymentWebhook.builder()
            .provider(provider)
            .providerEventId(truncate(callback.providerEventId(), MAX_PROVIDER_EVENT_ID_LENGTH))
            .rawPayload(payload)
            .signatureValid(callback.signatureValid())
            .processed(false)
            .build();

    // A forged callback must not take the row lock; it is only logged for audit.
    if (!callback.signatureValid()) {
      PaymentTransaction transaction = findTransaction(provider, result, false);
      if (transaction != null) {
        webhook.setTransactionId(transaction.getId());
      }
      webhookRepository.save(webhook);
      log.warn("Rejected {} callback {} with an invalid signature", provider, webhook.getId());
      return toResult(webhook, PaymentCallbackResult.Outcome.SIGNATURE_INVALID, transaction);
    }

    PaymentTransaction transaction = findTransaction(provider, result, true);
    if (transaction == null) {
      webhookRepository.save(webhook);
      log.warn("{} callback {} matches no payment transaction", provider, webhook.getId());
      return toResult(webhook, PaymentCallbackResult.Outcome.TRANSACTION_NOT_FOUND, null);
    }
    webhook.setTransactionId(transaction.getId());

    if (result.amount() != null && result.amount() != transaction.getAmount()) {
      webhookRepository.save(webhook);
      log.warn(
          "{} callback {} reports amount {} for transaction {} of amount {}",
          provider,
          webhook.getId(),
          result.amount(),
          transaction.getId(),
          transaction.getAmount());
      return toResult(webhook, PaymentCallbackResult.Outcome.AMOUNT_MISMATCH, transaction);
    }

    // Only PENDING moves, so a duplicated or late callback never emits a second event (NFR05).
    if (transaction.getStatus() != PaymentTransaction.Status.PENDING) {
      webhook.setProcessed(true);
      webhookRepository.save(webhook);
      log.info(
          "Ignored {} callback {}: transaction {} is already {}",
          provider,
          webhook.getId(),
          transaction.getId(),
          transaction.getStatus());
      return toResult(webhook, PaymentCallbackResult.Outcome.ALREADY_FINAL, transaction);
    }

    AppliedEvent applied = applyResult(transaction, result, Instant.now());
    webhook.setProcessed(true);
    webhookRepository.save(webhook);
    return new PaymentCallbackResult(
        webhook.getId(),
        PaymentCallbackResult.Outcome.APPLIED,
        transaction.getId(),
        transaction.getStatus(),
        applied.eventType(),
        applied.eventId());
  }

  @Override
  @Transactional
  public void expireOverdue(UUID orderId) {
    Instant now = Instant.now();
    // Only sessions whose expires_at plus the grace period has passed: now >= expires_at + grace.
    Instant expiredBefore = now.minus(sessionProperties.expiryGrace());
    List<PaymentTransaction> overdue =
        transactionRepository.findByOrderIdAndStatusAndExpiresAtLessThanEqual(
            orderId, PaymentTransaction.Status.PENDING, expiredBefore);
    for (PaymentTransaction transaction : overdue) {
      Optional<PaymentProvider> provider = providerRegistry.find(transaction.getProvider());
      Optional<ProviderPaymentResult> providerResult = Optional.empty();
      if (provider.isPresent()) {
        try {
          providerResult = provider.get().queryResult(transaction);
        } catch (RuntimeException ex) {
          // Expiring without the provider's answer could drop a payment that succeeded.
          log.warn(
              "Could not query {} for transaction {}; it stays PENDING",
              transaction.getProvider(),
              transaction.getId(),
              ex);
          continue;
        }
      }

      if (providerResult.isPresent()) {
        applyResult(transaction, providerResult.get(), now);
        continue;
      }
      transaction.setStatus(PaymentTransaction.Status.EXPIRED);
      transaction.setFailureReason(EXPIRED_REASON);
      eventProducer.publishFailed(transaction, null, now);
      log.info("Expired payment transaction {} of order {}", transaction.getId(), orderId);
    }
  }

  @Override
  @Transactional
  public boolean reconcile(UUID paymentTransactionId) {
    Optional<PaymentTransaction> locked =
        transactionRepository.findByIdForUpdate(paymentTransactionId);
    if (locked.isEmpty() || locked.get().getStatus() != PaymentTransaction.Status.PENDING) {
      return false;
    }
    PaymentTransaction transaction = locked.get();
    Optional<PaymentProvider> provider = providerRegistry.find(transaction.getProvider());
    if (provider.isEmpty()) {
      return false;
    }

    Optional<ProviderPaymentResult> providerResult = provider.get().queryResult(transaction);
    if (providerResult.isEmpty()) {
      return false;
    }
    ProviderPaymentResult result = providerResult.get();
    if (result.amount() != null && result.amount() != transaction.getAmount()) {
      log.warn(
          "{} reports amount {} for transaction {} of amount {}; left PENDING",
          transaction.getProvider(),
          result.amount(),
          transaction.getId(),
          transaction.getAmount());
      return false;
    }
    applyResult(transaction, result, Instant.now());
    log.info(
        "Reconciled {} transaction {} as {}",
        transaction.getProvider(),
        transaction.getId(),
        transaction.getStatus());
    return true;
  }

  private PaymentTransaction findTransaction(
      PaymentMethod.Provider provider, ProviderPaymentResult result, boolean lock) {
    if (result == null || result.paymentTransactionId() == null) {
      return null;
    }
    Optional<PaymentTransaction> found;
    if (lock) {
      found = transactionRepository.findByIdForUpdate(result.paymentTransactionId());
    } else {
      found = transactionRepository.findById(result.paymentTransactionId());
    }
    // A callback of one provider never settles a transaction created with another provider.
    return found.filter(transaction -> transaction.getProvider() == provider).orElse(null);
  }

  /** Moves a PENDING transaction to the reported outcome and writes the matching event. */
  private AppliedEvent applyResult(
      PaymentTransaction transaction, ProviderPaymentResult result, Instant now) {
    transaction.setProviderTransId(result.providerTransId());

    if (result.outcome() == ProviderPaymentResult.Outcome.SUCCESS) {
      transaction.setStatus(PaymentTransaction.Status.SUCCESS);
      transaction.setPaidAt(now);
      transaction.setFailureReason(null);
      UUID eventId = eventProducer.publishSucceeded(transaction);
      return new AppliedEvent(PaymentEventProducer.EVENT_TYPE_PAYMENT_SUCCEEDED, eventId);
    }

    PaymentTransaction.Status status = PaymentTransaction.Status.FAILED;
    if (result.outcome() == ProviderPaymentResult.Outcome.CANCELLED) {
      status = PaymentTransaction.Status.CANCELLED;
    }
    transaction.setStatus(status);
    transaction.setFailureReason(truncate(result.message(), MAX_FAILURE_REASON_LENGTH));
    UUID eventId = eventProducer.publishFailed(transaction, result.resultCode(), now);
    return new AppliedEvent(PaymentEventProducer.EVENT_TYPE_PAYMENT_FAILED, eventId);
  }

  private static PaymentCallbackResult toResult(
      PaymentWebhook webhook,
      PaymentCallbackResult.Outcome outcome,
      PaymentTransaction transaction) {
    UUID transactionId = transaction != null ? transaction.getId() : null;
    PaymentTransaction.Status status = transaction != null ? transaction.getStatus() : null;
    return new PaymentCallbackResult(webhook.getId(), outcome, transactionId, status, null, null);
  }

  private static String truncate(String value, int maxLength) {
    if (value == null || value.length() <= maxLength) {
      return value;
    }
    return value.substring(0, maxLength);
  }

  private record AppliedEvent(String eventType, UUID eventId) {}
}
