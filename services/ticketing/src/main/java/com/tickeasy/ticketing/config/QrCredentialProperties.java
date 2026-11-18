package com.tickeasy.ticketing.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Window and refresh cycle of the dynamic QR code (dynamic-qr-flow.md 2.1 and 2.2). */
@Component
@ConfigurationProperties("tickeasy.ticketing.qr")
@Getter
@Setter
public class QrCredentialProperties {
  /** Length of one QR step; the device signs {@code ticketId + floor(now / stepSeconds)}. */
  private int stepSeconds = 30;

  /** The QR key is issued only from this long before the session starts. */
  private Duration displayLeadTime = Duration.ofHours(24);

  /**
   * Server-side HMAC key that derives {@code qr_secret_hash} at issuance
   * (ticket-reservation-flow.md 1.4). Never logged and never sent to clients.
   */
  private String secretKey;
}
