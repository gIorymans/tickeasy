package com.tickeasy.payment.provider.zalopay;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServiceUnavailable;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.payment.config.ZaloPayProperties;
import com.tickeasy.payment.model.entity.PaymentMethod;
import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.provider.ProviderRefundRequest;
import com.tickeasy.payment.provider.ProviderRefundResult;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpRequest;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

class ZaloPayPaymentProviderTest {

  private static final long APP_ID = 2553L;
  private static final String KEY1 = "PcY4iZIKFCIdgZvA6ueMcMHHUbRLYjPL";
  private static final String KEY2 = "kLtgPl8HHhfvMuDHPwKfgfsY4Ydm9eIz";
  private static final String ENDPOINT = "https://sb-openapi.zalopay.vn/v2";
  private static final UUID REFUND_ID = UUID.fromString("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  private static final UUID TX_ID = UUID.fromString("11111111-2222-4333-8444-555555555555");
  private static final UUID ORDER_ID = UUID.fromString("99999999-8888-4777-8666-555555555555");
  private static final Instant CREATED_AT = Instant.parse("2026-12-01T18:00:00Z");

  private MockRestServiceServer mockServer;
  private ZaloPayPaymentProvider provider;

  @BeforeEach
  void setUp() {
    ZaloPayProperties properties =
        new ZaloPayProperties(
            true,
            APP_ID,
            KEY1,
            KEY2,
            ENDPOINT,
            "",
            "http://localhost:3000/orders/{orderId}/payment-result",
            Duration.ofSeconds(5));
    RestClient.Builder builder = RestClient.builder().baseUrl(ENDPOINT);
    mockServer = MockRestServiceServer.bindTo(builder).build();
    provider = new ZaloPayPaymentProvider(properties, new ObjectMapper(), builder.build());
  }

  @Test
  void refundSuccessSignsMacAndReturnsProviderRefundId() {
    String expectedMRefundId = ZaloPayPaymentProvider.mRefundId(APP_ID, REFUND_ID, CREATED_AT);
    mockServer
        .expect(requestTo(ENDPOINT + "/refund"))
        .andExpect(method(HttpMethod.POST))
        .andExpect(
            request -> {
              String body = ((MockClientHttpRequest) request).getBodyAsString();
              Map<String, String> form = parseForm(body);
              assertThat(form.get("m_refund_id")).isEqualTo(expectedMRefundId);
              assertThat(form.get("zp_trans_id")).isEqualTo("2612010000123");
              assertThat(form.get("amount")).isEqualTo("500000");
              String expectedMac =
                  ZaloPayPaymentProvider.sign(
                      KEY1,
                      String.join(
                          "|",
                          String.valueOf(APP_ID),
                          "2612010000123",
                          "500000",
                          form.get("description"),
                          form.get("timestamp")));
              assertThat(form.get("mac")).isEqualTo(expectedMac);
            })
        .andExpect(
            content()
                .formDataContains(
                    Map.of(
                        "app_id",
                        String.valueOf(APP_ID),
                        "m_refund_id",
                        expectedMRefundId,
                        "zp_trans_id",
                        "2612010000123",
                        "amount",
                        "500000")))
        .andRespond(
            withSuccess(
                "{\"return_code\":1,\"return_message\":\"Success\",\"refund_id\":\"zp-rf-999\"}",
                MediaType.APPLICATION_JSON));

    ProviderRefundResult result = provider.refund(sampleRequest("2612010000123"));

    mockServer.verify();
    assertThat(result.outcome()).isEqualTo(ProviderRefundResult.Outcome.SUCCESS);
    assertThat(result.providerRefundId()).isEqualTo("zp-rf-999");
  }

  @Test
  void refundMapsProcessingRetryablePermanentAndHttpErrors() {
    mockServer
        .expect(requestTo(ENDPOINT + "/refund"))
        .andRespond(
            withSuccess(
                "{\"return_code\":3,\"return_message\":\"Processing\"}",
                MediaType.APPLICATION_JSON));
    assertThat(provider.refund(sampleRequest("zp-1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.UNKNOWN);

    mockServer.reset();
    mockServer
        .expect(requestTo(ENDPOINT + "/refund"))
        .andRespond(
            withSuccess(
                "{\"return_code\":2,\"sub_return_code\":-54,"
                    + "\"sub_return_message\":\"Timeout\"}",
                MediaType.APPLICATION_JSON));
    ProviderRefundResult retryable = provider.refund(sampleRequest("zp-1"));
    assertThat(retryable.outcome()).isEqualTo(ProviderRefundResult.Outcome.RETRYABLE_FAILURE);
    assertThat(retryable.errorCode()).isEqualTo("ZALOPAY_SUB_-54");

    mockServer.reset();
    mockServer
        .expect(requestTo(ENDPOINT + "/refund"))
        .andRespond(
            withSuccess(
                "{\"return_code\":2,\"sub_return_code\":-101,"
                    + "\"sub_return_message\":\"Invalid balance\"}",
                MediaType.APPLICATION_JSON));
    ProviderRefundResult permanent = provider.refund(sampleRequest("zp-1"));
    assertThat(permanent.outcome()).isEqualTo(ProviderRefundResult.Outcome.PERMANENT_FAILURE);
    assertThat(permanent.errorCode()).isEqualTo("ZALOPAY_SUB_-101");

    mockServer.reset();
    mockServer.expect(requestTo(ENDPOINT + "/refund")).andRespond(withServiceUnavailable());
    assertThat(provider.refund(sampleRequest("zp-1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.UNKNOWN);

    mockServer.reset();
    mockServer
        .expect(requestTo(ENDPOINT + "/refund"))
        .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS));
    assertThat(provider.refund(sampleRequest("zp-1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.RETRYABLE_FAILURE);

    assertThat(provider.refund(sampleRequest(null)).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.PERMANENT_FAILURE);
  }

  @Test
  void queryRefundSignsMacAndMapsReturnCodes() {
    String expectedMRefundId = ZaloPayPaymentProvider.mRefundId(APP_ID, REFUND_ID, CREATED_AT);
    Refund refund =
        Refund.builder()
            .id(REFUND_ID)
            .orderId(ORDER_ID)
            .provider(PaymentMethod.Provider.ZALOPAY)
            .createdAt(CREATED_AT)
            .build();

    mockServer
        .expect(requestTo(ENDPOINT + "/query_refund"))
        .andExpect(method(HttpMethod.POST))
        .andExpect(
            request -> {
              String body = ((MockClientHttpRequest) request).getBodyAsString();
              Map<String, String> form = parseForm(body);
              assertThat(form.get("m_refund_id")).isEqualTo(expectedMRefundId);
              String expectedMac =
                  ZaloPayPaymentProvider.sign(
                      KEY1,
                      String.join(
                          "|", String.valueOf(APP_ID), expectedMRefundId, form.get("timestamp")));
              assertThat(form.get("mac")).isEqualTo(expectedMac);
            })
        .andExpect(
            content()
                .formDataContains(
                    Map.of("app_id", String.valueOf(APP_ID), "m_refund_id", expectedMRefundId)))
        .andRespond(
            withSuccess(
                "{\"return_code\":1,\"refund_id\":\"zp-rf-confirmed\"}",
                MediaType.APPLICATION_JSON));

    ProviderRefundResult success = provider.queryRefund(refund);
    mockServer.verify();
    assertThat(success.outcome()).isEqualTo(ProviderRefundResult.Outcome.SUCCESS);
    assertThat(success.providerRefundId()).isEqualTo("zp-rf-confirmed");

    mockServer.reset();
    mockServer
        .expect(requestTo(ENDPOINT + "/query_refund"))
        .andRespond(withStatus(HttpStatus.INTERNAL_SERVER_ERROR));
    assertThat(provider.queryRefund(refund).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.UNKNOWN);
  }

  @Test
  void verifyMacSignatureCalculationForRefundAndQuery() {
    String expectedMRefundId = ZaloPayPaymentProvider.mRefundId(APP_ID, REFUND_ID, CREATED_AT);
    assertThat(expectedMRefundId).isEqualTo("261202_2553_aaaaaaaabbbb4ccc");
    String mac = ZaloPayPaymentProvider.sign(KEY1, APP_ID + "|" + expectedMRefundId + "|123456");
    assertThat(mac).hasSize(64);
  }

  private static Map<String, String> parseForm(String body) {
    Map<String, String> parsed = new LinkedHashMap<>();
    if (body == null || body.isBlank()) {
      return parsed;
    }
    for (String pair : body.split("&")) {
      int idx = pair.indexOf('=');
      if (idx > 0) {
        String key = URLDecoder.decode(pair.substring(0, idx), StandardCharsets.UTF_8);
        String value = URLDecoder.decode(pair.substring(idx + 1), StandardCharsets.UTF_8);
        parsed.put(key, value);
      }
    }
    return parsed;
  }

  private static ProviderRefundRequest sampleRequest(String zpTransId) {
    return new ProviderRefundRequest(
        REFUND_ID,
        TX_ID,
        ORDER_ID,
        zpTransId,
        500_000L,
        "VND",
        "req-1:" + ORDER_ID,
        "Tickeasy refund",
        CREATED_AT);
  }
}
