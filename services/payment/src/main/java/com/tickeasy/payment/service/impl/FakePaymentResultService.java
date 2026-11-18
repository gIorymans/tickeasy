package com.tickeasy.payment.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.payment.exception.PaymentException;
import com.tickeasy.payment.model.dto.dev.FakePaymentResultRequest;
import com.tickeasy.payment.model.dto.dev.FakePaymentResultResponse;
import com.tickeasy.payment.model.dto.session.PaymentCallbackResult;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.provider.fake.FakePaymentProvider;
import com.tickeasy.payment.repository.PaymentTransactionRepository;
import com.tickeasy.payment.service.PaymentResultService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

/**
 * Dev-only driver of the fake gateway: builds the signed callback the gateway would send and hands
 * it to the shared result handling, exactly as a real webhook will. Not transactional itself, so
 * the payment_webhooks row of a rejected callback stays committed.
 */
@Service
@Profile({"dev", "local"})
@RequiredArgsConstructor
public class FakePaymentResultService {

  private final PaymentTransactionRepository transactionRepository;
  private final FakePaymentProvider fakePaymentProvider;
  private final PaymentResultService paymentResultService;

  public FakePaymentResultResponse simulate(FakePaymentResultRequest request) {
    UUID transactionId = UUID.fromString(request.paymentTransactionId());
    PaymentTransaction transaction =
        transactionRepository
            .findById(transactionId)
            .orElseThrow(() -> new PaymentException(ErrorCode.PAYMENT_TRANSACTION_NOT_FOUND));
    if (transaction.getProvider() != PaymentMethod.Provider.FAKE_PROVIDER) {
      throw new PaymentException(ErrorCode.PAYMENT_TRANSACTION_PROVIDER_MISMATCH);
    }

    boolean invalidSignature = Boolean.TRUE.equals(request.invalidSignature());
    JsonNode payload =
        fakePaymentProvider.buildCallback(
            transaction, request.result(), request.failureReason(), invalidSignature);
    PaymentCallbackResult result =
        paymentResultService.handleCallback(PaymentMethod.Provider.FAKE_PROVIDER, payload);

    if (result.outcome() == PaymentCallbackResult.Outcome.SIGNATURE_INVALID) {
      throw new PaymentException(ErrorCode.PAYMENT_CALLBACK_SIGNATURE_INVALID);
    }

    String transactionStatus = null;
    if (result.transactionStatus() != null) {
      transactionStatus = result.transactionStatus().name();
    }
    return new FakePaymentResultResponse(
        result.webhookId(),
        result.paymentTransactionId(),
        result.outcome().name(),
        transactionStatus,
        result.eventType(),
        result.eventId());
  }
}
