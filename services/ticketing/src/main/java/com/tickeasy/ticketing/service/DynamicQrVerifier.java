package com.tickeasy.ticketing.service;

import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.model.dto.CheckinResult;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

/**
 * Verifies dynamic QR payloads ({@code {ticketId}.{step}.{signature}}) with {@code +/- 1} step
 * tolerance and decides check-in outcomes in the security-first order required by {@code
 * online-checkin-flow.md} and {@code offline-checkin-flow.md}. Never logs secrets or raw payloads.
 */
@Component
public class DynamicQrVerifier {

  private static final String HMAC_ALGORITHM = "HmacSHA256";
  private static final Base64.Encoder BASE64_URL_NO_PAD = Base64.getUrlEncoder().withoutPadding();

  private final int stepSeconds;

  public DynamicQrVerifier(QrCredentialProperties qrProperties) {
    int configured = qrProperties.getStepSeconds();
    if (configured < 1) {
      throw new IllegalArgumentException("tickeasy.ticketing.qr.step-seconds must be positive");
    }
    this.stepSeconds = configured;
  }

  /**
   * Parsed {@code {ticketId}.{step}.{signature}} token; redacts the signature in {@code toString}.
   */
  public record ParsedQr(UUID ticketId, long step, String signature) {

    @Override
    public String toString() {
      return "ParsedQr[ticketId=" + ticketId + ", step=" + step + ", signature=redacted]";
    }
  }

  /** Parses a dynamic QR string without logging or throwing on malformed payloads. */
  public Optional<ParsedQr> parse(String rawPayload) {
    if (rawPayload == null) {
      return Optional.empty();
    }
    String trimmed = rawPayload.trim();
    if (trimmed.isEmpty()) {
      return Optional.empty();
    }
    String[] parts = trimmed.split("\\.", -1);
    if (parts.length != 3
        || parts[0].isEmpty()
        || parts[1].isEmpty()
        || parts[2].isEmpty()
        || !parts[0].matches(Patterns.UUID)) {
      return Optional.empty();
    }
    long step;
    try {
      step = Long.parseLong(parts[1]);
    } catch (NumberFormatException ex) {
      return Optional.empty();
    }
    return Optional.of(new ParsedQr(UUID.fromString(parts[0]), step, parts[2]));
  }

  /** Returns the time-step bucket at the given instant. */
  public long stepAt(Instant referenceTime) {
    return Math.floorDiv(referenceTime.getEpochSecond(), stepSeconds);
  }

  /** Signs {@code ticketId + step} with {@code qrSecretHash} using HMAC-SHA256 base64url no-pad. */
  public String sign(String qrSecretHash, UUID ticketId, long step) {
    if (qrSecretHash == null || qrSecretHash.isEmpty() || ticketId == null) {
      throw new IllegalArgumentException("QR secret and ticketId are required to sign");
    }
    byte[] keyBytes = qrSecretHash.getBytes(StandardCharsets.UTF_8);
    byte[] messageBytes = (ticketId.toString() + step).getBytes(StandardCharsets.UTF_8);
    try {
      Mac mac = Mac.getInstance(HMAC_ALGORITHM);
      mac.init(new SecretKeySpec(keyBytes, HMAC_ALGORITHM));
      return BASE64_URL_NO_PAD.encodeToString(mac.doFinal(messageBytes));
    } catch (NoSuchAlgorithmException | InvalidKeyException ex) {
      throw new IllegalStateException("Cannot verify dynamic QR signature", ex);
    }
  }

  /** Returns true when {@code qr.step()} is within {@code +/- 1} step and the HMAC matches. */
  public boolean verify(ParsedQr qr, String qrSecretHash, Instant referenceTime) {
    if (qr == null || qrSecretHash == null || qrSecretHash.isEmpty() || referenceTime == null) {
      return false;
    }
    long expectedStep = stepAt(referenceTime);
    if (Math.abs(qr.step() - expectedStep) > 1L) {
      return false;
    }
    String expectedSignature = sign(qrSecretHash, qr.ticketId(), qr.step());
    return MessageDigest.isEqual(
        expectedSignature.getBytes(StandardCharsets.UTF_8),
        qr.signature().getBytes(StandardCharsets.UTF_8));
  }

  /** True when {@code referenceTime} lies inside {@code [checkinOpensAt, checkinClosesAt)}. */
  public boolean isWithinWindow(
      Instant referenceTime, Instant checkinOpensAt, Instant checkinClosesAt) {
    if (referenceTime == null || checkinOpensAt == null || checkinClosesAt == null) {
      return false;
    }
    return !referenceTime.isBefore(checkinOpensAt) && referenceTime.isBefore(checkinClosesAt);
  }

  /**
   * Evaluates a check-in attempt in the documented priority order: 1) check-in window, 2) ticket
   * existence, 3) QR signature (for {@code QR_SCAN}) before status, 4) {@code VOIDED}/{@code
   * CANCELLATION_PENDING}, 5) event mismatch, 6) session mismatch, 7) {@code CHECKED_IN}, 8) {@code
   * VALID}.
   */
  public CheckinResult evaluate(
      Ticket ticket,
      ParsedQr qr,
      CheckinScan.Method method,
      UUID eventId,
      UUID sessionId,
      Instant referenceTime,
      Instant checkinOpensAt,
      Instant checkinClosesAt) {
    if (!isWithinWindow(referenceTime, checkinOpensAt, checkinClosesAt) || ticket == null) {
      return CheckinResult.INVALID;
    }
    if (method == CheckinScan.Method.QR_SCAN
        && (qr == null
            || !ticket.getId().equals(qr.ticketId())
            || !verify(qr, ticket.getQrSecretHash(), referenceTime))) {
      return CheckinResult.INVALID;
    }
    if (ticket.getStatus() == Ticket.Status.VOIDED
        || ticket.getStatus() == Ticket.Status.CANCELLATION_PENDING) {
      return CheckinResult.INVALID;
    }
    if (!ticket.getEventId().equals(eventId)) {
      return CheckinResult.WRONG_EVENT;
    }
    if (!ticket.getSessionId().equals(sessionId)) {
      return CheckinResult.WRONG_SESSION;
    }
    if (ticket.getStatus() == Ticket.Status.CHECKED_IN) {
      return CheckinResult.ALREADY_CHECKED_IN;
    }
    if (ticket.getStatus() == Ticket.Status.VALID) {
      return CheckinResult.ACCEPTED;
    }
    return CheckinResult.INVALID;
  }
}
