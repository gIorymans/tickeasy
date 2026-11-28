package com.tickeasy.payment.provider.fake;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.payment.config.FakeProviderProperties;
import com.tickeasy.payment.model.entity.Refund;
import com.tickeasy.payment.provider.ProviderRefundRequest;
import com.tickeasy.payment.provider.ProviderRefundResult;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class FakePaymentProviderTest {

  private static final UUID REFUND_ID = UUID.fromString("aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee");
  private static final UUID TX_ID = UUID.fromString("11111111-2222-4333-8444-555555555555");
  private static final UUID ORDER_ID = UUID.fromString("99999999-8888-4777-8666-555555555555");

  @Test
  void refundDefaultsToSuccessAndSupportsSimulationMarkers() {
    FakePaymentProvider provider =
        new FakePaymentProvider(
            new FakeProviderProperties("http://localhost:3000/pay", "secret", "SUCCESS"),
            new ObjectMapper());

    ProviderRefundResult ok = provider.refund(request("buyer-cancel:123"));
    assertThat(ok.outcome()).isEqualTo(ProviderRefundResult.Outcome.SUCCESS);
    assertThat(ok.providerRefundId()).startsWith("FAKE-RF-");

    assertThat(provider.refund(request("simulate-retry:1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.RETRYABLE_FAILURE);
    assertThat(provider.refund(request("simulate-unknown:1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.UNKNOWN);
    assertThat(provider.refund(request("simulate-failed:1")).outcome())
        .isEqualTo(ProviderRefundResult.Outcome.PERMANENT_FAILURE);
  }

  @Test
  void queryRefundDefaultsToSuccessAndSupportsSimulationMarkers() {
    FakePaymentProvider provider =
        new FakePaymentProvider(
            new FakeProviderProperties("http://localhost:3000/pay", "secret", null),
            new ObjectMapper());

    assertThat(
            provider
                .queryRefund(Refund.builder().id(REFUND_ID).idempotencyKey("k1").build())
                .outcome())
        .isEqualTo(ProviderRefundResult.Outcome.SUCCESS);
    assertThat(
            provider
                .queryRefund(
                    Refund.builder().id(REFUND_ID).idempotencyKey("simulate-unknown-fail").build())
                .outcome())
        .isEqualTo(ProviderRefundResult.Outcome.PERMANENT_FAILURE);
    assertThat(
            provider
                .queryRefund(
                    Refund.builder().id(REFUND_ID).idempotencyKey("simulate-unknown-retry").build())
                .outcome())
        .isEqualTo(ProviderRefundResult.Outcome.RETRYABLE_FAILURE);
    assertThat(
            provider
                .queryRefund(
                    Refund.builder().id(REFUND_ID).idempotencyKey("simulate-unknown-still").build())
                .outcome())
        .isEqualTo(ProviderRefundResult.Outcome.UNKNOWN);
  }

  private static ProviderRefundRequest request(String idempotencyKey) {
    return new ProviderRefundRequest(
        REFUND_ID,
        TX_ID,
        ORDER_ID,
        "FAKE-TRANS-1",
        500_000L,
        "VND",
        idempotencyKey,
        "Refund",
        Instant.now());
  }
}
