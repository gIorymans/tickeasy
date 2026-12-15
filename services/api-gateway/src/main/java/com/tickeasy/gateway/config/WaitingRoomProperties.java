package com.tickeasy.gateway.config;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "tickeasy.gateway.waiting-room")
public class WaitingRoomProperties {

  /** Minimum time between two admission batches of one session, shared by all instances. */
  private Duration admissionInterval = Duration.ofSeconds(5);

  /** Buyers taken from the head of the queue per admission batch. */
  private int admissionBatchSize = 100;

  /**
   * Buyers admitted per admission interval across all sessions, by batch or straight from joining.
   * The default of 900 per 5 seconds stays under the 750 RPS checkout load (4 requests per
   * purchase, about 190 purchases a second) that Booking passed in the P7 load test before it had
   * scaled out.
   */
  private int globalAdmissionBatchSize = 900;

  /** Lifetime of a queue pass once issued. */
  private Duration passTtl = Duration.ofMinutes(5);

  /** Lifetime of an entry still waiting in the queue. */
  private Duration entryTtl = Duration.ofHours(6);

  /** Lifetime of an admitted entry; kept beyond the pass so clients can still read its outcome. */
  private Duration admittedEntryTtl = Duration.ofMinutes(15);

  /**
   * How long before the sale start buyers of an event with its own waiting room may join the draw
   * (booking-reservation-business.md 4.2).
   */
  private Duration preQueueWindow = Duration.ofMinutes(30);

  /**
   * How long a buyer of an event with its own waiting room may be gone from the waiting room before
   * the place is lost (booking-reservation-business.md 4.5). The open SSE stream refreshes it four
   * times per timeout.
   */
  private Duration presenceTimeout = Duration.ofMinutes(2);

  /** Period between two SSE updates. */
  private Duration eventInterval = Duration.ofSeconds(5);

  /** Maximum lifetime of one SSE connection; EventSource clients reconnect afterwards. */
  private Duration eventStreamTimeout = Duration.ofMinutes(30);

  /**
   * Firing alerts not refreshed within this window are ignored, so a lost resolved notification
   * cannot keep the waiting room enabled forever.
   */
  private Duration alertExpiry = Duration.ofHours(6);

  /**
   * How long a resolved alert still counts as firing, so the room does not switch off as soon as
   * metrics dip below a threshold. Must not exceed {@link #alertExpiry}.
   */
  private Duration alertRecoveryHold = Duration.ofMinutes(10);

  /** Shared secret the SigNoz webhook sends as a Bearer token or Basic auth password. */
  private String webhookSecret;

  public Duration getAdmissionInterval() {
    return admissionInterval;
  }

  public void setAdmissionInterval(Duration admissionInterval) {
    this.admissionInterval = admissionInterval;
  }

  public int getAdmissionBatchSize() {
    return admissionBatchSize;
  }

  public void setAdmissionBatchSize(int admissionBatchSize) {
    this.admissionBatchSize = admissionBatchSize;
  }

  public int getGlobalAdmissionBatchSize() {
    return globalAdmissionBatchSize;
  }

  public void setGlobalAdmissionBatchSize(int globalAdmissionBatchSize) {
    this.globalAdmissionBatchSize = globalAdmissionBatchSize;
  }

  public Duration getPassTtl() {
    return passTtl;
  }

  public void setPassTtl(Duration passTtl) {
    this.passTtl = passTtl;
  }

  public Duration getEntryTtl() {
    return entryTtl;
  }

  public void setEntryTtl(Duration entryTtl) {
    this.entryTtl = entryTtl;
  }

  public Duration getAdmittedEntryTtl() {
    return admittedEntryTtl;
  }

  public void setAdmittedEntryTtl(Duration admittedEntryTtl) {
    this.admittedEntryTtl = admittedEntryTtl;
  }

  public Duration getPreQueueWindow() {
    return preQueueWindow;
  }

  public void setPreQueueWindow(Duration preQueueWindow) {
    this.preQueueWindow = preQueueWindow;
  }

  public Duration getPresenceTimeout() {
    return presenceTimeout;
  }

  public void setPresenceTimeout(Duration presenceTimeout) {
    this.presenceTimeout = presenceTimeout;
  }

  public Duration getEventInterval() {
    return eventInterval;
  }

  public void setEventInterval(Duration eventInterval) {
    this.eventInterval = eventInterval;
  }

  public Duration getEventStreamTimeout() {
    return eventStreamTimeout;
  }

  public void setEventStreamTimeout(Duration eventStreamTimeout) {
    this.eventStreamTimeout = eventStreamTimeout;
  }

  public Duration getAlertExpiry() {
    return alertExpiry;
  }

  public void setAlertExpiry(Duration alertExpiry) {
    this.alertExpiry = alertExpiry;
  }

  public Duration getAlertRecoveryHold() {
    return alertRecoveryHold;
  }

  public void setAlertRecoveryHold(Duration alertRecoveryHold) {
    this.alertRecoveryHold = alertRecoveryHold;
  }

  public String getWebhookSecret() {
    return webhookSecret;
  }

  public void setWebhookSecret(String webhookSecret) {
    this.webhookSecret = webhookSecret;
  }
}
