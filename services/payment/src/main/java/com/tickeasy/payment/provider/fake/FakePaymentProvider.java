package com.tickeasy.payment.provider.fake;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.tickeasy.payment.config.FakeProviderProperties;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.PaymentTransaction;
import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.provider.PaymentProvider;
import com.tickeasy.payment.provider.ProviderCallback;
import com.tickeasy.payment.provider.ProviderPaymentResult;
import com.tickeasy.payment.provider.ProviderRefundRequest;
import com.tickeasy.payment.provider.ProviderRefundResult;
import com.tickeasy.payment.provider.ProviderSession;
import com.tickeasy.payment.provider.ProviderSessionRequest;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/**
 * In-process stand-in for a gateway, only in the dev and local profiles, so the payment flow can be
 * exercised before MoMo is integrated. Callbacks are HMAC-SHA256 signed like a MoMo IPN, so the
 * signature check runs on the same path a real gateway uses. Result codes mirror MoMo: {@code 0}
 * success, {@code 1006} cancelled by the buyer, anything else a failure.
 */
@Component
@Profile({"dev", "local"})
@RequiredArgsConstructor
public class FakePaymentProvider implements PaymentProvider {

  public static final String RESULT_CODE_SUCCESS = "0";
  public static final String RESULT_CODE_CANCELLED = "1006";
  public static final String RESULT_CODE_FAILED = "99";

  private static final String HMAC_ALGORITHM = "HmacSHA256";
  private static final String PARTNER_CODE = "FAKE_PROVIDER";

  private final FakeProviderProperties properties;
  private final ObjectMapper objectMapper;

  @Override
  public PaymentMethod.Provider provider() {
    return PaymentMethod.Provider.FAKE_PROVIDER;
  }

  /**
   * Points at the Web App fake checkout page, which reports the buyer's choice through the dev
   * endpoint. The query only helps that page render and return; the dev endpoint trusts none of it.
   */
  @Override
  public ProviderSession createSession(ProviderSessionRequest request) {
    String payUrl =
        properties.payUrlBase()
            + "/"
            + request.paymentTransactionId()
            + "?orderId="
            + request.orderId()
            + "&amount="
            + request.amount()
            + (request.expiresAt() == null ? "" : "&expiresAt=" + request.expiresAt());
    return new ProviderSession(payUrl, null, null);
  }

  @Override
  public ProviderCallback verifyCallback(JsonNode payload) {
    String requestId = text(payload, "requestId");
    String transactionIdText = text(payload, "paymentTransactionId");
    String providerTransId = text(payload, "providerTransId");
    String resultCode = text(payload, "resultCode");
    String signature = text(payload, "signature");
    JsonNode amountNode = payload.path("amount");
    if (requestId == null
        || transactionIdText == null
        || providerTransId == null
        || resultCode == null
        || signature == null
        || !amountNode.canConvertToLong()) {
      return new ProviderCallback(false, requestId, null);
    }

    UUID paymentTransactionId;
    try {
      paymentTransactionId = UUID.fromString(transactionIdText);
    } catch (IllegalArgumentException ex) {
      return new ProviderCallback(false, requestId, null);
    }

    long amount = amountNode.asLong();
    String expected =
        sign(rawSignature(amount, paymentTransactionId, providerTransId, requestId, resultCode));
    boolean signatureValid =
        MessageDigest.isEqual(
            expected.getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));

    ProviderPaymentResult result =
        new ProviderPaymentResult(
            paymentTransactionId,
            requestId,
            providerTransId,
            amount,
            toOutcome(resultCode),
            resultCode,
            text(payload, "message"));
    return new ProviderCallback(signatureValid, requestId, result);
  }

  /** The fake gateway never settles on its own; only the dev endpoint produces results. */
  @Override
  public Optional<ProviderPaymentResult> queryResult(PaymentTransaction transaction) {
    return Optional.empty();
  }

  @Override
  public ProviderRefundResult refund(ProviderRefundRequest request) {
    String key = request.idempotencyKey();
    String outcome = resolveRefundOutcome(key);
    return switch (outcome) {
      case "RETRYABLE_FAILURE" ->
          ProviderRefundResult.retryableFailure(
              "FAKE_TEMPORARY_ERROR", "Simulated retryable failure", "RETRY_SCHEDULED");
      case "UNKNOWN" ->
          ProviderRefundResult.unknown("PROCESSING", "Simulated unknown provider refund status");
      case "PERMANENT_FAILURE" ->
          ProviderRefundResult.permanentFailure(
              "FAKE_PERMANENT_ERROR", "Simulated permanent refund rejection", "FAILED");
      default -> ProviderRefundResult.success(fakeRefundId(request.refundId()), "SUCCESS");
    };
  }

  @Override
  public ProviderRefundResult queryRefund(Refund refund) {
    String key = refund.getIdempotencyKey();
    if (key != null) {
      if (key.contains("simulate-unknown-fail")) {
        return ProviderRefundResult.permanentFailure(
            "FAKE_QUERY_REJECTED", "Simulated failed status on query", "FAILED");
      }
      if (key.contains("simulate-unknown-retry")) {
        return ProviderRefundResult.retryableFailure(
            "FAKE_QUERY_RETRY", "Simulated retryable status on query", "RETRY_SCHEDULED");
      }
      if (key.contains("simulate-unknown-still")) {
        return ProviderRefundResult.unknown(
            "PROCESSING", "Simulated still-processing status on query");
      }
    }
    return ProviderRefundResult.success(fakeRefundId(refund.getId()), "SUCCESS");
  }

  private String resolveRefundOutcome(String idempotencyKey) {
    if (idempotencyKey != null) {
      if (idempotencyKey.contains("simulate-retry")) {
        return "RETRYABLE_FAILURE";
      }
      if (idempotencyKey.contains("simulate-unknown")) {
        return "UNKNOWN";
      }
      if (idempotencyKey.contains("simulate-failed")) {
        return "PERMANENT_FAILURE";
      }
    }
    String configured = properties.defaultRefundOutcome();
    if (configured != null && !configured.isBlank()) {
      return configured.trim().toUpperCase(Locale.ROOT);
    }
    return "SUCCESS";
  }

  private static String fakeRefundId(UUID refundId) {
    return "FAKE-RF-" + refundId.toString().replace("-", "");
  }

  /**
   * Builds the signed callback body the fake gateway would send for a transaction.
   *
   * @param invalidSignature true to send a forged signature, to exercise the rejection path
   */
  public JsonNode buildCallback(
      PaymentTransaction transaction,
      ProviderPaymentResult.Outcome outcome,
      String failureReason,
      boolean invalidSignature) {
    String requestId = UUID.randomUUID().toString();
    String providerTransId = "FAKE-" + UUID.randomUUID().toString().replace("-", "");
    String resultCode = toResultCode(outcome);

    String message = "Successful.";
    if (outcome != ProviderPaymentResult.Outcome.SUCCESS) {
      message = failureReason != null ? failureReason : defaultFailureMessage(outcome);
    }

    String signature =
        sign(
            rawSignature(
                transaction.getAmount(),
                transaction.getId(),
                providerTransId,
                requestId,
                resultCode));
    if (invalidSignature) {
      signature = sign("forged:" + signature);
    }

    ObjectNode payload = objectMapper.createObjectNode();
    payload.put("partnerCode", PARTNER_CODE);
    payload.put("requestId", requestId);
    payload.put("paymentTransactionId", transaction.getId().toString());
    payload.put("orderId", transaction.getOrderId().toString());
    payload.put("amount", transaction.getAmount());
    payload.put("providerTransId", providerTransId);
    payload.put("resultCode", resultCode);
    payload.put("message", message);
    payload.put("responseTime", Instant.now().toEpochMilli());
    payload.put("signature", signature);
    return payload;
  }

  private static String rawSignature(
      long amount,
      UUID paymentTransactionId,
      String providerTransId,
      String requestId,
      String resultCode) {
    return "amount="
        + amount
        + "&paymentTransactionId="
        + paymentTransactionId
        + "&providerTransId="
        + providerTransId
        + "&requestId="
        + requestId
        + "&resultCode="
        + resultCode;
  }

  private String sign(String raw) {
    try {
      Mac mac = Mac.getInstance(HMAC_ALGORITHM);
      byte[] key = properties.secretKey().getBytes(StandardCharsets.UTF_8);
      mac.init(new SecretKeySpec(key, HMAC_ALGORITHM));
      byte[] digest = mac.doFinal(raw.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(digest);
    } catch (GeneralSecurityException ex) {
      throw new IllegalStateException("HmacSHA256 is not available", ex);
    }
  }

  private static ProviderPaymentResult.Outcome toOutcome(String resultCode) {
    if (RESULT_CODE_SUCCESS.equals(resultCode)) {
      return ProviderPaymentResult.Outcome.SUCCESS;
    }
    if (RESULT_CODE_CANCELLED.equals(resultCode)) {
      return ProviderPaymentResult.Outcome.CANCELLED;
    }
    return ProviderPaymentResult.Outcome.FAILED;
  }

  private static String toResultCode(ProviderPaymentResult.Outcome outcome) {
    return switch (outcome) {
      case SUCCESS -> RESULT_CODE_SUCCESS;
      case CANCELLED -> RESULT_CODE_CANCELLED;
      case FAILED -> RESULT_CODE_FAILED;
    };
  }

  private static String defaultFailureMessage(ProviderPaymentResult.Outcome outcome) {
    if (outcome == ProviderPaymentResult.Outcome.CANCELLED) {
      return "Buyer cancelled the transaction";
    }
    return "Transaction failed at the fake provider";
  }

  private static String text(JsonNode payload, String field) {
    JsonNode node = payload.path(field);
    if (!node.isTextual() || node.asText().isBlank()) {
      return null;
    }
    return node.asText();
  }
}
