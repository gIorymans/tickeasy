package com.tickeasy.ticketing.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyIterable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.model.dto.event.OrderPaidPayload;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.TicketRepository;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

/**
 * Sprint 2, Ticketing, unit test: "QR động: HMAC theo ticketId và step, chấp nhận lệch ±1 bước".
 * Only the QR key derivation exists in Ticketing ({@code qr_secret_hash = HMAC-SHA256(secretKey,
 * ticketId + sessionId)}, ticket-reservation-flow.md 1.4). The per-step signature is made on the
 * web app and there is no verify function yet, so the +-1 step tolerance is NOT covered here.
 * Script: docs/04-testing/scripts/s2-ticketing-qr-secret-unit-case.md
 */
class TicketQrSecretTest {

  private static final String SECRET = "unit-test-secret";
  private static final UUID SESSION = UUID.fromString("00000000-0000-4000-8000-0000000000a1");

  private TicketRepository repository;
  private QrCredentialProperties properties;
  private TicketIssuanceServiceImpl service;

  @BeforeEach
  void setUp() {
    repository = mock(TicketRepository.class);
    properties = new QrCredentialProperties();
    properties.setSecretKey(SECRET);
    service =
        new TicketIssuanceServiceImpl(
            repository,
            mock(OutboxWriter.class),
            properties,
            Clock.fixed(Instant.parse("2026-12-01T00:00:00Z"), ZoneOffset.UTC));
  }

  private static OrderPaidPayload order(int items) {
    List<OrderPaidPayload.Item> list =
        java.util.stream.IntStream.range(0, items)
            .mapToObj(
                i -> new OrderPaidPayload.Item(UUID.randomUUID().toString(), "Hạng " + i, "A" + i))
            .toList();
    return new OrderPaidPayload(
        UUID.randomUUID().toString(),
        UUID.randomUUID().toString(),
        "Event",
        SESSION.toString(),
        Instant.parse("2026-12-20T12:00:00Z"),
        UUID.randomUUID().toString(),
        new OrderPaidPayload.Contact("A", "a@example.com", "0900000000"),
        list);
  }

  private List<Ticket> issue(OrderPaidPayload payload) {
    when(repository.existsByOrderId(UUID.fromString(payload.orderId()))).thenReturn(false);
    service.issueTickets(payload, UUID.randomUUID(), "corr");
    @SuppressWarnings("unchecked")
    ArgumentCaptor<Iterable<Ticket>> captor = ArgumentCaptor.forClass(Iterable.class);
    verify(repository).saveAll(captor.capture());
    List<Ticket> tickets = new java.util.ArrayList<>();
    captor.getValue().forEach(tickets::add);
    return tickets;
  }

  private static String hmac(String key, String message) throws Exception {
    Mac mac = Mac.getInstance("HmacSHA256");
    mac.init(new SecretKeySpec(key.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
    return Base64.getEncoder()
        .encodeToString(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
  }

  @Test
  @DisplayName("Q1: qr_secret_hash = Base64(HMAC-SHA256(secretKey, ticketId + sessionId))")
  void secretMatchesIndependentHmac() throws Exception {
    List<Ticket> tickets = issue(order(1));
    Ticket ticket = tickets.get(0);
    assertThat(ticket.getQrSecretHash())
        .isEqualTo(hmac(SECRET, ticket.getId().toString() + SESSION));
  }

  @Test
  @DisplayName("Q2: mỗi vé có khóa khác nhau; khóa khác key hệ thống thì ra giá trị khác")
  void secretsDifferPerTicketAndKey() throws Exception {
    List<Ticket> tickets = issue(order(2));
    assertThat(tickets.get(0).getQrSecretHash()).isNotEqualTo(tickets.get(1).getQrSecretHash());
    Ticket first = tickets.get(0);
    assertThat(first.getQrSecretHash())
        .isNotEqualTo(hmac("other-secret", first.getId().toString() + SESSION));
  }

  @Test
  @DisplayName("Q3: thiếu secret-key (null hoặc rỗng) thì không phát vé, không lưu")
  void missingSecretKeyFailsBeforeSave() {
    properties.setSecretKey(" ");
    OrderPaidPayload payload = order(1);
    when(repository.existsByOrderId(UUID.fromString(payload.orderId()))).thenReturn(false);
    assertThatThrownBy(() -> service.issueTickets(payload, UUID.randomUUID(), "corr"))
        .isInstanceOf(IllegalStateException.class);
    properties.setSecretKey(null);
    assertThatThrownBy(() -> service.issueTickets(payload, UUID.randomUUID(), "corr"))
        .isInstanceOf(IllegalStateException.class);
    org.mockito.Mockito.verify(repository, org.mockito.Mockito.never()).saveAll(anyIterable());
  }
}
