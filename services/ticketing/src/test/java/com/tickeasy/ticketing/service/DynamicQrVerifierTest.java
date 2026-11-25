package com.tickeasy.ticketing.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.model.dto.CheckinResult;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class DynamicQrVerifierTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OTHER_EVENT_ID =
      UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID SESSION_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID OTHER_SESSION_ID =
      UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID TICKET_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final String QR_SECRET = "base64-qr-secret-key-for-ticket";
  private static final Instant OPENS_AT = Instant.parse("2026-12-20T08:00:00Z");
  private static final Instant CLOSES_AT = Instant.parse("2026-12-20T12:00:00Z");
  private static final Instant NOW = Instant.parse("2026-12-20T10:00:15Z");

  private DynamicQrVerifier verifier;

  @BeforeEach
  void setUp() {
    QrCredentialProperties properties = new QrCredentialProperties();
    properties.setStepSeconds(30);
    verifier = new DynamicQrVerifier(properties);
  }

  @Test
  void verifyAcceptsCurrentAndAdjacentStepsAndRejectsTwoStepsDrift() {
    long currentStep = verifier.stepAt(NOW);
    assertThat(verifyAtStep(currentStep)).isTrue();
    assertThat(verifyAtStep(currentStep - 1)).isTrue();
    assertThat(verifyAtStep(currentStep + 1)).isTrue();
    assertThat(verifyAtStep(currentStep - 2)).isFalse();
    assertThat(verifyAtStep(currentStep + 2)).isFalse();
  }

  @Test
  void parseRejectsMalformedPayloadsAndRedactsSignatureInToString() {
    assertThat(verifier.parse(null)).isEmpty();
    assertThat(verifier.parse("   ")).isEmpty();
    assertThat(verifier.parse("only-two.parts")).isEmpty();
    assertThat(verifier.parse("not-a-uuid.100.sig")).isEmpty();
    assertThat(verifier.parse(TICKET_ID + ".not-a-number.sig")).isEmpty();
    assertThat(verifier.parse(TICKET_ID + ".100.")).isEmpty();

    Optional<DynamicQrVerifier.ParsedQr> parsed =
        verifier.parse(" " + TICKET_ID + ".100.secretSig ");
    assertThat(parsed).isPresent();
    assertThat(parsed.get().toString()).doesNotContain("secretSig");
  }

  @Test
  void evaluateChecksSignatureBeforeTicketStatusEventAndSession() {
    Ticket wrongEventCheckedIn = ticket(Ticket.Status.CHECKED_IN, OTHER_EVENT_ID, OTHER_SESSION_ID);
    long currentStep = verifier.stepAt(NOW);
    DynamicQrVerifier.ParsedQr invalidSig =
        new DynamicQrVerifier.ParsedQr(TICKET_ID, currentStep, "tampered-signature");

    CheckinResult result =
        verifier.evaluate(
            wrongEventCheckedIn,
            invalidSig,
            CheckinScan.Method.QR_SCAN,
            EVENT_ID,
            SESSION_ID,
            NOW,
            OPENS_AT,
            CLOSES_AT);

    assertThat(result).isEqualTo(CheckinResult.INVALID);
  }

  @Test
  void evaluateReturnsInvalidForVoidedAndCancellationPendingEvenWithValidSignature() {
    DynamicQrVerifier.ParsedQr validQr = signedQr(verifier.stepAt(NOW));

    assertThat(
            verifier.evaluate(
                ticket(Ticket.Status.VOIDED, EVENT_ID, SESSION_ID),
                validQr,
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                NOW,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.INVALID);

    assertThat(
            verifier.evaluate(
                ticket(Ticket.Status.CANCELLATION_PENDING, EVENT_ID, SESSION_ID),
                validQr,
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                NOW,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.INVALID);
  }

  @Test
  void evaluateFollowsPriorityOrderWindowEventSessionAlreadyCheckedInAccepted() {
    DynamicQrVerifier.ParsedQr validQr = signedQr(verifier.stepAt(NOW));
    Ticket validTicket = ticket(Ticket.Status.VALID, EVENT_ID, SESSION_ID);

    assertThat(
            verifier.evaluate(
                validTicket,
                signedQr(verifier.stepAt(OPENS_AT.minusSeconds(1))),
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                OPENS_AT.minusSeconds(1),
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.INVALID);

    assertThat(
            verifier.evaluate(
                validTicket,
                signedQr(verifier.stepAt(CLOSES_AT)),
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                CLOSES_AT,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.INVALID);

    assertThat(
            verifier.evaluate(
                validTicket,
                signedQr(verifier.stepAt(OPENS_AT)),
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                OPENS_AT,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.ACCEPTED);

    assertThat(
            verifier.evaluate(
                ticket(Ticket.Status.CHECKED_IN, OTHER_EVENT_ID, OTHER_SESSION_ID),
                validQr,
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                NOW,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.WRONG_EVENT);

    assertThat(
            verifier.evaluate(
                ticket(Ticket.Status.CHECKED_IN, EVENT_ID, OTHER_SESSION_ID),
                validQr,
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                NOW,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.WRONG_SESSION);

    assertThat(
            verifier.evaluate(
                ticket(Ticket.Status.CHECKED_IN, EVENT_ID, SESSION_ID),
                validQr,
                CheckinScan.Method.QR_SCAN,
                EVENT_ID,
                SESSION_ID,
                NOW,
                OPENS_AT,
                CLOSES_AT))
        .isEqualTo(CheckinResult.ALREADY_CHECKED_IN);
  }

  @Test
  void evaluateSkipsQrSignatureForManualMethod() {
    Ticket validTicket = ticket(Ticket.Status.VALID, EVENT_ID, SESSION_ID);

    CheckinResult result =
        verifier.evaluate(
            validTicket,
            null,
            CheckinScan.Method.MANUAL,
            EVENT_ID,
            SESSION_ID,
            NOW,
            OPENS_AT,
            CLOSES_AT);

    assertThat(result).isEqualTo(CheckinResult.ACCEPTED);
  }

  @Test
  void privacyUtilHashesNormalizedDigitsAndMasksPii() throws Exception {
    byte[] expectedBytes =
        MessageDigest.getInstance("SHA-256").digest("0901234567".getBytes(StandardCharsets.UTF_8));
    String expectedHex = HexFormat.of().formatHex(expectedBytes);

    assertThat(CheckinPrivacyUtil.hashPhone("+84 090-123-4567"))
        .isNotEqualTo(CheckinPrivacyUtil.hashPhone("0901234567"));
    assertThat(CheckinPrivacyUtil.hashPhone("090-123 4567")).isEqualTo(expectedHex);
    assertThat(CheckinPrivacyUtil.maskPhone("0901234567")).isEqualTo("090****567");
    assertThat(CheckinPrivacyUtil.maskName("Nguyen Van An")).isEqualTo("N***** V** A*");
  }

  private boolean verifyAtStep(long step) {
    return verifier.verify(signedQr(step), QR_SECRET, NOW);
  }

  private DynamicQrVerifier.ParsedQr signedQr(long step) {
    return new DynamicQrVerifier.ParsedQr(
        TICKET_ID, step, verifier.sign(QR_SECRET, TICKET_ID, step));
  }

  private Ticket ticket(Ticket.Status status, UUID eventId, UUID sessionId) {
    return Ticket.builder()
        .id(TICKET_ID)
        .orderId(UUID.randomUUID())
        .orderItemId(UUID.randomUUID())
        .eventId(eventId)
        .sessionId(sessionId)
        .customerName("Nguyen Van An")
        .customerPhone("0901234567")
        .qrSecretHash(QR_SECRET)
        .status(status)
        .build();
  }
}
