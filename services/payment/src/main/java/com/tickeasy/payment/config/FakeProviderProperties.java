package com.tickeasy.payment.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Settings of the dev-only fake gateway.
 *
 * @param payUrlBase base of the fake payment link; the transaction id is appended
 * @param secretKey HMAC key signing fake callbacks; a dev value, never a real gateway secret
 * @param defaultRefundOutcome default refund outcome in dev/local profiles (defaults to SUCCESS)
 */
@ConfigurationProperties(prefix = "tickeasy.payment.fake-provider")
public record FakeProviderProperties(
    String payUrlBase, String secretKey, String defaultRefundOutcome) {

  public FakeProviderProperties {
    if (defaultRefundOutcome == null || defaultRefundOutcome.isBlank()) {
      defaultRefundOutcome = "SUCCESS";
    }
  }
}
