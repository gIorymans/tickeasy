package com.tickeasy.payment.provider.zalopay;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.payment.config.ZaloPayProperties;
import com.tickeasy.payment.exception.PaymentException;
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
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

/**
 * ZaloPay Payment Gateway (OpenAPI v2). The transaction id is sent as {@code app_trans_id} in the
 * form {@code yyMMdd_<uuid hex>} (39 characters, date in GMT+7 as ZaloPay reconciles by Vietnam
 * date), so callbacks and queries map back to the transaction without a lookup column.
 *
 * <p>ZaloPay only calls back on success; failures and abandonment are learned from the query API.
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "tickeasy.payment.zalopay", name = "enabled", havingValue = "true")
public class ZaloPayPaymentProvider implements PaymentProvider {

  static final int RETURN_CODE_SUCCESS = 1;
  static final int RETURN_CODE_FAILED = 2;
  static final int RETURN_CODE_PROCESSING = 3;

  private static final Set<Integer> RETRYABLE_SUB_RETURN_CODES =
      Set.of(0, -1, -53, -54, -401, -402, -429, -500, -503, 429, 500, 502, 503, 504);

  private static final String HMAC_ALGORITHM = "HmacSHA256";
  private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
  private static final DateTimeFormatter APP_TRANS_DATE = DateTimeFormatter.ofPattern("yyMMdd");
  private static final String APP_USER = "tickeasy";
  private static final String EMPTY_ITEMS = "[]";
  private static final int MAX_DESCRIPTION_LENGTH = 256;

  /** ZaloPay accepts an order lifetime between 300 seconds and 30 days. */
  private static final long MIN_EXPIRE_SECONDS = 300;

  private final ZaloPayProperties properties;
  private final ObjectMapper objectMapper;
  private final RestClient restClient;

  @Autowired
  public ZaloPayPaymentProvider(ZaloPayProperties properties, ObjectMapper objectMapper) {
    this(properties, objectMapper, buildRestClient(properties));
  }

  ZaloPayPaymentProvider(
      ZaloPayProperties properties, ObjectMapper objectMapper, RestClient restClient) {
    this.properties = properties;
    this.objectMapper = objectMapper;
    this.restClient = restClient;
  }

  private static RestClient buildRestClient(ZaloPayProperties properties) {
    Duration timeout = properties.timeout() != null ? properties.timeout() : Duration.ofSeconds(10);
    JdkClientHttpRequestFactory requestFactory =
        new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(timeout).build());
    requestFactory.setReadTimeout(timeout);
    return RestClient.builder()
        .baseUrl(properties.endpoint())
        .requestFactory(requestFactory)
        .build();
  }

  @Override
  public PaymentMethod.Provider provider() {
    return PaymentMethod.Provider.ZALOPAY;
  }

  @Override
  public ProviderSession createSession(ProviderSessionRequest request) {
    // Same date source as queryResult, so a session created around midnight is
    // still queried right.
    Instant createdAt = request.createdAt() != null ? request.createdAt() : Instant.now();
    String appTransId = appTransId(request.paymentTransactionId(), createdAt);
    long appTime = Instant.now().toEpochMilli();
    String embedData = embedData(request.orderId());

    MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
    form.add("app_id", String.valueOf(properties.appId()));
    form.add("app_trans_id", appTransId);
    form.add("app_user", APP_USER);
    form.add("app_time", String.valueOf(appTime));
    form.add("amount", String.valueOf(request.amount()));
    form.add("item", EMPTY_ITEMS);
    form.add("embed_data", embedData);
    form.add("description", description(request));
    form.add("bank_code", "");
    if (properties.callbackUrl() != null && !properties.callbackUrl().isBlank()) {
      form.add("callback_url", properties.callbackUrl());
    }
    if (request.expiresAt() != null) {
      long seconds = Duration.between(Instant.now(), request.expiresAt()).toSeconds();
      form.add("expire_duration_seconds", String.valueOf(Math.max(seconds, MIN_EXPIRE_SECONDS)));
    }
    form.add(
        "mac",
        sign(
            properties.key1(),
            String.join(
                "|",
                String.valueOf(properties.appId()),
                appTransId,
                APP_USER,
                String.valueOf(request.amount()),
                String.valueOf(appTime),
                embedData,
                EMPTY_ITEMS)));

    JsonNode response = post("/create", form);
    if (response.path("return_code").asInt() != RETURN_CODE_SUCCESS
        || !response.path("order_url").isTextual()) {
      log.warn(
          "ZaloPay rejected order {} of transaction {}: {} {}",
          appTransId,
          request.paymentTransactionId(),
          response.path("sub_return_code").asText(),
          response.path("sub_return_message").asText());
      throw new PaymentException(ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE);
    }
    return new ProviderSession(response.path("order_url").asText(), null, null);
  }

  /**
   * Callback body is {@code {"data": "<json string>", "mac": "...", "type": 1}}; the mac is
   * HMAC-SHA256 of the raw {@code data} string with key2.
   */
  @Override
  public ProviderCallback verifyCallback(JsonNode payload) {
    String data = text(payload, "data");
    String mac = text(payload, "mac");
    if (data == null || mac == null) {
      return new ProviderCallback(false, null, null);
    }
    boolean signatureValid =
        MessageDigest.isEqual(
            sign(properties.key2(), data).getBytes(StandardCharsets.UTF_8),
            mac.getBytes(StandardCharsets.UTF_8));

    JsonNode callbackData;
    try {
      callbackData = objectMapper.readTree(data);
    } catch (JsonProcessingException ex) {
      return new ProviderCallback(false, null, null);
    }
    String appTransId = text(callbackData, "app_trans_id");
    String zpTransId = callbackData.path("zp_trans_id").asText(null);
    UUID transactionId = transactionId(appTransId).orElse(null);
    if (transactionId == null) {
      // Signed by ZaloPay but not for a Tickeasy transaction: logged as matching
      // nothing.
      return new ProviderCallback(signatureValid, zpTransId, null);
    }

    JsonNode amountNode = callbackData.path("amount");
    Long amount = amountNode.canConvertToLong() ? amountNode.asLong() : null;
    ProviderPaymentResult result =
        new ProviderPaymentResult(
            transactionId,
            zpTransId,
            zpTransId,
            amount,
            ProviderPaymentResult.Outcome.SUCCESS,
            String.valueOf(RETURN_CODE_SUCCESS),
            "Successful.");
    return new ProviderCallback(signatureValid, zpTransId, result);
  }

  /**
   * Query API: {@code return_code} 1 paid, 2 failed, 3 not paid yet or still processing. An order
   * the buyer never paid stays 3, so it is left to expire on the Tickeasy side.
   */
  @Override
  public Optional<ProviderPaymentResult> queryResult(PaymentTransaction transaction) {
    String appTransId = appTransId(transaction.getId(), transaction.getCreatedAt());
    MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
    form.add("app_id", String.valueOf(properties.appId()));
    form.add("app_trans_id", appTransId);
    form.add(
        "mac",
        sign(
            properties.key1(),
            String.join("|", String.valueOf(properties.appId()), appTransId, properties.key1())));

    JsonNode response = post("/query", form);
    int returnCode = response.path("return_code").asInt();
    String zpTransId = response.path("zp_trans_id").asText(null);
    if ("0".equals(zpTransId)) {
      zpTransId = null;
    }
    String message = response.path("return_message").asText(null);

    if (returnCode == RETURN_CODE_SUCCESS) {
      JsonNode amountNode = response.path("amount");
      Long amount = amountNode.canConvertToLong() ? amountNode.asLong() : null;
      return Optional.of(
          new ProviderPaymentResult(
              transaction.getId(),
              null,
              zpTransId,
              amount,
              ProviderPaymentResult.Outcome.SUCCESS,
              String.valueOf(returnCode),
              message));
    }
    if (returnCode == RETURN_CODE_FAILED) {
      return Optional.of(
          new ProviderPaymentResult(
              transaction.getId(),
              null,
              zpTransId,
              null,
              ProviderPaymentResult.Outcome.FAILED,
              response.path("sub_return_code").asText(String.valueOf(returnCode)),
              message));
    }
    return Optional.empty();
  }

  @Override
  public ProviderRefundResult refund(ProviderRefundRequest request) {
    if (request.providerTransId() == null || request.providerTransId().isBlank()) {
      return ProviderRefundResult.permanentFailure(
          "MISSING_PROVIDER_TRANS_ID",
          "Original ZaloPay zp_trans_id is missing",
          "INVALID_TRANSACTION");
    }

    Instant createdAt =
        request.refundCreatedAt() != null ? request.refundCreatedAt() : Instant.now();
    String mRefundId = mRefundId(properties.appId(), request.refundId(), createdAt);
    long timestamp = Instant.now().toEpochMilli();
    String description = refundDescription(request);

    MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
    form.add("m_refund_id", mRefundId);
    form.add("app_id", String.valueOf(properties.appId()));
    form.add("zp_trans_id", request.providerTransId());
    form.add("amount", String.valueOf(request.refundAmount()));
    form.add("timestamp", String.valueOf(timestamp));
    form.add("description", description);
    form.add(
        "mac",
        sign(
            properties.key1(),
            String.join(
                "|",
                String.valueOf(properties.appId()),
                request.providerTransId(),
                String.valueOf(request.refundAmount()),
                description,
                String.valueOf(timestamp))));

    JsonNode response;
    try {
      response = post("/refund", form);
    } catch (HttpClientErrorException.TooManyRequests ex) {
      return ProviderRefundResult.retryableFailure(
          "ZALOPAY_RATE_LIMITED", ex.getMessage(), "HTTP_429");
    } catch (HttpClientErrorException ex) {
      return ProviderRefundResult.permanentFailure(
          "ZALOPAY_HTTP_" + ex.getStatusCode().value(),
          ex.getMessage(),
          "HTTP_" + ex.getStatusCode().value());
    } catch (HttpServerErrorException | ResourceAccessException ex) {
      log.warn("Ambiguous ZaloPay refund response for refund {}", request.refundId(), ex);
      return ProviderRefundResult.unknown("GATEWAY_TIMEOUT_OR_5XX", ex.getMessage());
    } catch (RuntimeException ex) {
      log.warn("Unexpected error calling ZaloPay /refund for refund {}", request.refundId(), ex);
      return ProviderRefundResult.unknown("GATEWAY_ERROR", ex.getMessage());
    }

    return mapRefundResponse(response, mRefundId);
  }

  @Override
  public ProviderRefundResult queryRefund(Refund refund) {
    Instant createdAt = refund.getCreatedAt() != null ? refund.getCreatedAt() : Instant.now();
    String mRefundId = mRefundId(properties.appId(), refund.getId(), createdAt);
    long timestamp = Instant.now().toEpochMilli();

    MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
    form.add("app_id", String.valueOf(properties.appId()));
    form.add("m_refund_id", mRefundId);
    form.add("timestamp", String.valueOf(timestamp));
    form.add(
        "mac",
        sign(
            properties.key1(),
            String.join(
                "|", String.valueOf(properties.appId()), mRefundId, String.valueOf(timestamp))));

    JsonNode response;
    try {
      response = post("/query_refund", form);
    } catch (RuntimeException ex) {
      log.warn("Failed querying ZaloPay /query_refund for refund {}", refund.getId(), ex);
      return ProviderRefundResult.unknown("QUERY_ERROR", ex.getMessage());
    }

    return mapRefundResponse(response, mRefundId);
  }

  private ProviderRefundResult mapRefundResponse(JsonNode response, String mRefundId) {
    int returnCode = response.path("return_code").asInt(-1);
    int subReturnCode = response.path("sub_return_code").asInt(0);
    String message =
        firstNonBlank(
            response.path("sub_return_message").asText(null),
            response.path("return_message").asText(null),
            "ZaloPay return_code=" + returnCode);

    if (returnCode == RETURN_CODE_SUCCESS) {
      String refundId = response.path("refund_id").asText(null);
      if (refundId == null || refundId.isBlank() || "0".equals(refundId)) {
        refundId = mRefundId;
      }
      return ProviderRefundResult.success(refundId, String.valueOf(returnCode));
    }

    if (returnCode == RETURN_CODE_PROCESSING) {
      return ProviderRefundResult.unknown("PROCESSING", message);
    }

    if (returnCode == RETURN_CODE_FAILED) {
      String errorCode =
          subReturnCode != 0 ? "ZALOPAY_SUB_" + subReturnCode : "ZALOPAY_CODE_" + returnCode;
      if (RETRYABLE_SUB_RETURN_CODES.contains(subReturnCode)) {
        return ProviderRefundResult.retryableFailure(
            errorCode, message, String.valueOf(returnCode));
      }
      return ProviderRefundResult.permanentFailure(errorCode, message, String.valueOf(returnCode));
    }

    return ProviderRefundResult.unknown("RETURN_CODE_" + returnCode, message);
  }

  static String mRefundId(long appId, UUID refundId, Instant at) {
    String date = APP_TRANS_DATE.format(at.atZone(VIETNAM));
    String compact = refundId.toString().replace("-", "").substring(0, 16);
    return date + "_" + appId + "_" + compact;
  }

  private static String refundDescription(ProviderRefundRequest request) {
    String desc =
        request.description() != null && !request.description().isBlank()
            ? request.description()
            : "Tickeasy - Hoan tien don hang " + request.orderId();
    return desc.length() <= MAX_DESCRIPTION_LENGTH
        ? desc
        : desc.substring(0, MAX_DESCRIPTION_LENGTH);
  }

  private static String firstNonBlank(String... values) {
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value;
      }
    }
    return null;
  }

  /** {@code yyMMdd_<32 hex>}; the date is the Vietnam date of {@code at}. */
  static String appTransId(UUID transactionId, Instant at) {
    String date = APP_TRANS_DATE.format(at.atZone(VIETNAM));
    return date + "_" + transactionId.toString().replace("-", "");
  }

  /** Reverses {@link #appTransId}; empty for ids Tickeasy did not create. */
  static Optional<UUID> transactionId(String appTransId) {
    if (appTransId == null) {
      return Optional.empty();
    }
    int separator = appTransId.indexOf('_');
    String hex = appTransId.substring(separator + 1);
    if (separator != 6 || hex.length() != 32 || !hex.matches("[0-9a-f]{32}")) {
      return Optional.empty();
    }
    String dashed =
        hex.substring(0, 8)
            + "-"
            + hex.substring(8, 12)
            + "-"
            + hex.substring(12, 16)
            + "-"
            + hex.substring(16, 20)
            + "-"
            + hex.substring(20);
    return Optional.of(UUID.fromString(dashed));
  }

  static String sign(String key, String data) {
    try {
      Mac mac = Mac.getInstance(HMAC_ALGORITHM);
      mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), HMAC_ALGORITHM));
      return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    } catch (GeneralSecurityException ex) {
      throw new IllegalStateException("HmacSHA256 is not available", ex);
    }
  }

  private String embedData(UUID orderId) {
    String template = properties.redirectUrlTemplate();
    if (template == null || template.isBlank()) {
      return "{}";
    }
    String redirectUrl = template.replace("{orderId}", orderId.toString());
    try {
      return objectMapper.writeValueAsString(Map.of("redirecturl", redirectUrl));
    } catch (JsonProcessingException ex) {
      throw new IllegalStateException("Cannot serialize ZaloPay embed_data", ex);
    }
  }

  private static String description(ProviderSessionRequest request) {
    String description =
        request.orderInfo() != null && !request.orderInfo().isBlank()
            ? request.orderInfo()
            : "Tickeasy - Thanh toan don hang " + request.orderId();
    return description.length() <= MAX_DESCRIPTION_LENGTH
        ? description
        : description.substring(0, MAX_DESCRIPTION_LENGTH);
  }

  private JsonNode post(String path, MultiValueMap<String, String> form) {
    String body =
        restClient
            .post()
            .uri(path)
            .contentType(MediaType.APPLICATION_FORM_URLENCODED)
            .body(form)
            .retrieve()
            .body(String.class);
    try {
      return objectMapper.readTree(body == null ? "{}" : body);
    } catch (JsonProcessingException ex) {
      throw new IllegalStateException("ZaloPay answered a body that is not JSON", ex);
    }
  }

  private static String text(JsonNode node, String field) {
    JsonNode value = node.path(field);
    if (!value.isTextual() || value.asText().isBlank()) {
      return null;
    }
    return value.asText();
  }
}
