package com.tickeasy.analytics.event.consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.PlatformDailyStatRepository;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.service.impl.CheckinStatsIngestionServiceImpl;
import com.tickeasy.analytics.service.impl.FinancialFactServiceImpl;
import com.tickeasy.common.event.EventEnvelope;
import com.tickeasy.common.outbox.InboxService;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class FinancialFactAndStatsConsumerTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID SESSION_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORDER_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID PAYMENT_TX_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID TICKET_CLASS_VIP =
      UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final UUID TICKET_CLASS_GA =
      UUID.fromString("77777777-7777-4777-8777-777777777777");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-27T08:00:00Z");

  private ObjectMapper objectMapper;
  private InMemoryInboxService inboxService;
  private InMemoryFactStore factStore;
  private InMemoryEventSalesDailyStore salesDailyStore;
  private InMemoryPlatformDailyStore platformDailyStore;
  private InMemorySessionCheckinStore checkinStore;
  private OrderEventsConsumer orderEventsConsumer;
  private TicketEventsConsumer ticketEventsConsumer;

  @BeforeEach
  void setUp() {
    objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    Validator validator = Validation.buildDefaultValidatorFactory().getValidator();
    inboxService = new InMemoryInboxService();
    factStore = new InMemoryFactStore();
    salesDailyStore = new InMemoryEventSalesDailyStore();
    platformDailyStore = new InMemoryPlatformDailyStore();
    checkinStore = new InMemorySessionCheckinStore();
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    FinancialFactServiceImpl financialFactService =
        new FinancialFactServiceImpl(
            factStore.proxy(),
            salesDailyStore.proxy(),
            platformDailyStore.proxy(),
            checkinStore.proxy(),
            clock);
    CheckinStatsIngestionServiceImpl checkinIngestionService =
        new CheckinStatsIngestionServiceImpl(checkinStore.proxy(), clock);
    EnvelopePayloadReader payloadReader = new EnvelopePayloadReader(objectMapper, validator);

    orderEventsConsumer =
        new OrderEventsConsumer(objectMapper, inboxService, payloadReader, financialFactService);
    ticketEventsConsumer =
        new TicketEventsConsumer(
            objectMapper, inboxService, payloadReader, checkinIngestionService);
  }

  @Test
  void orderPaidUpdatesFactsSalesDailyAndPlatformStatsAndDeduplicatesByEventId() throws Exception {
    UUID sourceEventId = UUID.randomUUID();
    String json = buildOrderPaidEnvelope(sourceEventId, ORDER_ID, 1_500_000L, 1_500_000L);

    orderEventsConsumer.onOrderEvent(json);
    orderEventsConsumer.onOrderEvent(json);

    assertThat(factStore.facts).hasSize(1);
    SettlementFinancialFact fact = factStore.facts.get(0);
    assertThat(fact.getFactType()).isEqualTo(SettlementFinancialFact.Type.ORDER_PAID);
    assertThat(fact.getOrderId()).isEqualTo(ORDER_ID);
    assertThat(fact.getPayableAmount()).isEqualTo(1_500_000L);
    assertThat(fact.getPlatformFeeAmount()).isEqualTo(75_000L);

    LocalDate salesDate = LocalDate.of(2026, 11, 20);
    EventSalesDaily vipRow =
        salesDailyStore.rows.get(new EventSalesDaily.Id(EVENT_ID, TICKET_CLASS_VIP, salesDate));
    EventSalesDaily gaRow =
        salesDailyStore.rows.get(new EventSalesDaily.Id(EVENT_ID, TICKET_CLASS_GA, salesDate));
    assertThat(vipRow).isNotNull();
    assertThat(vipRow.getTicketsSold()).isEqualTo(2);
    assertThat(vipRow.getGrossAmount()).isEqualTo(1_000_000L);
    assertThat(vipRow.getNetAmount()).isEqualTo(1_000_000L);
    assertThat(gaRow).isNotNull();
    assertThat(gaRow.getTicketsSold()).isEqualTo(1);
    assertThat(gaRow.getGrossAmount()).isEqualTo(500_000L);

    PlatformDailyStat dailyStat = platformDailyStore.rows.get(salesDate);
    assertThat(dailyStat).isNotNull();
    assertThat(dailyStat.getGmv()).isEqualTo(1_500_000L);
    assertThat(dailyStat.getPlatformFeeRevenue()).isEqualTo(75_000L);
    assertThat(dailyStat.getTotalOrders()).isEqualTo(1);
    assertThat(dailyStat.getTicketsSold()).isEqualTo(3);

    UUID secondEventId = UUID.randomUUID();
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(secondEventId, ORDER_ID, 1_500_000L, 1_500_000L));
    assertThat(factStore.facts).hasSize(1);
    assertThat(dailyStat.getTotalOrders()).isEqualTo(1);
  }

  @Test
  void orderPaidRejectsPayableMismatch() throws Exception {
    String json = buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_400_000L);
    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(json))
        .isInstanceOf(IllegalArgumentException.class);
    assertThat(factStore.facts).isEmpty();
  }

  @Test
  void orderCancelledUnpaidSkipsFinancialFactAndRejectsInvalidReason() throws Exception {
    String expiredJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(), ORDER_ID, false, "PAYMENT_EXPIRED", 0L, 0L, 0L, 0L);
    orderEventsConsumer.onOrderEvent(expiredJson);
    assertThat(factStore.facts).isEmpty();

    String badUnpaidJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(), ORDER_ID, false, "BUYER_CANCELLED", 0L, 0L, 0L, 0L);
    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(badUnpaidJson))
        .isInstanceOf(IllegalArgumentException.class);
  }

  @Test
  void orderCancelledPaidRecordsFactAllocatesRefundAndDecrementsSessionTotalTickets()
      throws Exception {
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));
    checkinStore.proxy().upsertTicketsIssuedDelta(SESSION_ID, EVENT_ID, 5, FIXED_NOW);

    String cancelJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(),
            ORDER_ID,
            true,
            "BUYER_CANCELLED",
            1_500_000L,
            1_050_000L,
            450_000L,
            10_000L);
    orderEventsConsumer.onOrderEvent(cancelJson);

    assertThat(factStore.facts).hasSize(2);
    SettlementFinancialFact cancelFact = factStore.facts.get(1);
    assertThat(cancelFact.getFactType()).isEqualTo(SettlementFinancialFact.Type.ORDER_CANCELLED);
    assertThat(cancelFact.getRefundedAmount()).isEqualTo(1_050_000L);
    assertThat(cancelFact.getRetainedAmount()).isEqualTo(450_000L);
    assertThat(cancelFact.getGatewayRefundFeeAmount()).isEqualTo(10_000L);
    assertThat(cancelFact.getOrganizerLiabilityAmount()).isZero();

    LocalDate cancelDate = LocalDate.of(2026, 11, 22);
    EventSalesDaily vipRefund =
        salesDailyStore.rows.get(new EventSalesDaily.Id(EVENT_ID, TICKET_CLASS_VIP, cancelDate));
    EventSalesDaily gaRefund =
        salesDailyStore.rows.get(new EventSalesDaily.Id(EVENT_ID, TICKET_CLASS_GA, cancelDate));
    assertThat(vipRefund.getTicketsRefunded()).isEqualTo(2);
    assertThat(vipRefund.getRefundedAmount()).isEqualTo(700_000L);
    assertThat(vipRefund.getNetAmount()).isEqualTo(-700_000L);
    assertThat(gaRefund.getTicketsRefunded()).isEqualTo(1);
    assertThat(gaRefund.getRefundedAmount()).isEqualTo(350_000L);

    PlatformDailyStat cancelDayStat = platformDailyStore.rows.get(cancelDate);
    assertThat(cancelDayStat.getTicketsRefunded()).isEqualTo(3);

    SessionCheckinStat checkinStat = checkinStore.rows.get(SESSION_ID);
    assertThat(checkinStat.getTotalTickets()).isEqualTo(2);
  }

  @Test
  void orderCancelledPaidWithZeroRefundAndFeeShortfallComputesLiability() throws Exception {
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));

    UUID secondOrderId = UUID.randomUUID();
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), secondOrderId, 1_500_000L, 1_500_000L));

    String zeroRefundJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(), ORDER_ID, true, "BUYER_CANCELLED", 1_500_000L, 0L, 1_500_000L, 0L);
    orderEventsConsumer.onOrderEvent(zeroRefundJson);
    SettlementFinancialFact zeroRefundFact =
        factStore.facts.stream()
            .filter(
                f ->
                    f.getOrderId().equals(ORDER_ID)
                        && f.getFactType() == SettlementFinancialFact.Type.ORDER_CANCELLED)
            .findFirst()
            .orElseThrow();
    assertThat(zeroRefundFact.getRefundedAmount()).isZero();
    assertThat(zeroRefundFact.getRetainedAmount()).isEqualTo(1_500_000L);
    assertThat(zeroRefundFact.getOrganizerLiabilityAmount()).isZero();

    String shortfallJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(),
            secondOrderId,
            true,
            "BUYER_CANCELLED",
            1_500_000L,
            1_450_000L,
            50_000L,
            10_000L);
    orderEventsConsumer.onOrderEvent(shortfallJson);
    SettlementFinancialFact shortfallFact =
        factStore.facts.stream()
            .filter(
                f ->
                    f.getOrderId().equals(secondOrderId)
                        && f.getFactType() == SettlementFinancialFact.Type.ORDER_CANCELLED)
            .findFirst()
            .orElseThrow();
    assertThat(shortfallFact.getOrganizerLiabilityAmount()).isEqualTo(55_000L);
  }

  @Test
  void organizerOrderRefundCompletedRecordsFactWithoutPlatformFeeAndWithoutFakeSalesRow()
      throws Exception {
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));
    int salesRowsBefore = salesDailyStore.rows.size();

    String organizerRefundJson =
        buildOrganizerRefundCompletedEnvelope(
            UUID.randomUUID(), ORDER_ID, "ORGANIZER_COMPENSATION");
    orderEventsConsumer.onOrderEvent(organizerRefundJson);

    assertThat(factStore.facts).hasSize(2);
    SettlementFinancialFact refundFact = factStore.facts.get(1);
    assertThat(refundFact.getFactType())
        .isEqualTo(SettlementFinancialFact.Type.ORGANIZER_REFUND_COMPLETED);
    assertThat(refundFact.getPlatformFeeAmount()).isZero();
    assertThat(refundFact.getRetainedAmount()).isZero();
    assertThat(refundFact.getGatewayPaymentFeeAmount()).isEqualTo(20_000L);
    assertThat(refundFact.getGatewayRefundFeeAmount()).isEqualTo(15_000L);
    assertThat(refundFact.getOrganizerLiabilityAmount()).isEqualTo(35_000L);
    assertThat(refundFact.getRefundReasonType()).isEqualTo("ORGANIZER_COMPENSATION");
    assertThat(salesDailyStore.rows).hasSize(salesRowsBefore);
  }

  @Test
  void orderCancelledPaidBeforeOrderPaidThrowsAndRollsBackInboxForRetry() throws Exception {
    UUID cancelEventId = UUID.randomUUID();
    String cancelJson =
        buildOrderCancelledEnvelope(
            cancelEventId,
            ORDER_ID,
            true,
            "BUYER_CANCELLED",
            1_500_000L,
            1_050_000L,
            450_000L,
            10_000L);

    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(cancelJson))
        .isInstanceOf(IllegalStateException.class);
    assertThat(factStore.facts).isEmpty();
    assertThat(salesDailyStore.rows).isEmpty();
    assertThat(platformDailyStore.rows).isEmpty();

    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));
    orderEventsConsumer.onOrderEvent(cancelJson);

    assertThat(factStore.facts).hasSize(2);
    assertThat(factStore.facts.get(1).getFactType())
        .isEqualTo(SettlementFinancialFact.Type.ORDER_CANCELLED);
    assertThat(factStore.facts.get(1).getSourceEventId()).isEqualTo(cancelEventId);
    assertThat(platformDailyStore.rows.get(LocalDate.of(2026, 11, 22)).getTicketsRefunded())
        .isEqualTo(3);
  }

  @Test
  void organizerOrderRefundCompletedBeforeOrderPaidThrowsAndRollsBackInboxForRetry()
      throws Exception {
    UUID refundEventId = UUID.randomUUID();
    String organizerRefundJson =
        buildOrganizerRefundCompletedEnvelope(refundEventId, ORDER_ID, "SESSION_CANCELLED");

    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(organizerRefundJson))
        .isInstanceOf(IllegalStateException.class);
    assertThat(factStore.facts).isEmpty();

    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));
    orderEventsConsumer.onOrderEvent(organizerRefundJson);

    assertThat(factStore.facts).hasSize(2);
    assertThat(factStore.facts.get(1).getFactType())
        .isEqualTo(SettlementFinancialFact.Type.ORGANIZER_REFUND_COMPLETED);
    assertThat(factStore.facts.get(1).getSourceEventId()).isEqualTo(refundEventId);
  }

  @Test
  void orderCancelledPaidRejectsAmountMismatchAndInvalidReason() throws Exception {
    orderEventsConsumer.onOrderEvent(
        buildOrderPaidEnvelope(UUID.randomUUID(), ORDER_ID, 1_500_000L, 1_500_000L));

    String mismatchJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(),
            ORDER_ID,
            true,
            "BUYER_CANCELLED",
            1_500_000L,
            500_000L,
            500_000L,
            10_000L);
    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(mismatchJson))
        .isInstanceOf(IllegalArgumentException.class);

    String invalidReasonJson =
        buildOrderCancelledEnvelope(
            UUID.randomUUID(), ORDER_ID, true, "PAYMENT_FAILED", 1_500_000L, 0L, 1_500_000L, 0L);
    assertThatThrownBy(() -> orderEventsConsumer.onOrderEvent(invalidReasonJson))
        .isInstanceOf(IllegalArgumentException.class);

    assertThat(factStore.facts).hasSize(1);
    assertThat(platformDailyStore.rows.get(LocalDate.of(2026, 11, 22))).isNull();
  }

  @Test
  void ticketEventsConsumerUpdatesSessionCheckinStatsAndDeduplicates() throws Exception {
    UUID issuedEventId = UUID.randomUUID();
    String issuedJson = buildTicketsIssuedEnvelope(issuedEventId);
    ticketEventsConsumer.onTicketEvent(issuedJson);
    ticketEventsConsumer.onTicketEvent(issuedJson);

    UUID checkedInEventId = UUID.randomUUID();
    String checkedInJson = buildTicketCheckedInEnvelope(checkedInEventId);
    ticketEventsConsumer.onTicketEvent(checkedInJson);
    ticketEventsConsumer.onTicketEvent(checkedInJson);

    SessionCheckinStat stat = checkinStore.rows.get(SESSION_ID);
    assertThat(stat).isNotNull();
    assertThat(stat.getEventId()).isEqualTo(EVENT_ID);
    assertThat(stat.getTotalTickets()).isEqualTo(2);
    assertThat(stat.getCheckedInTickets()).isEqualTo(1);
  }

  @Test
  void consumersRejectUnsupportedEventVersion() throws Exception {
    EventEnvelope badOrderVersion =
        new EventEnvelope(
            UUID.randomUUID(),
            "ORDER_PAID",
            2,
            FIXED_NOW,
            "booking-service",
            null,
            null,
            objectMapper.createObjectNode());
    assertThatThrownBy(
            () ->
                orderEventsConsumer.onOrderEvent(objectMapper.writeValueAsString(badOrderVersion)))
        .isInstanceOf(IllegalArgumentException.class);

    EventEnvelope badTicketVersion =
        new EventEnvelope(
            UUID.randomUUID(),
            "TICKET_CHECKED_IN",
            2,
            FIXED_NOW,
            "ticketing-service",
            null,
            null,
            objectMapper.createObjectNode());
    assertThatThrownBy(
            () ->
                ticketEventsConsumer.onTicketEvent(
                    objectMapper.writeValueAsString(badTicketVersion)))
        .isInstanceOf(IllegalArgumentException.class);
  }

  private String buildOrderPaidEnvelope(
      UUID eventId, UUID orderId, long subtotalAmount, long payableAmount) throws Exception {
    Map<String, Object> payload = new HashMap<>();
    payload.put("orderId", orderId.toString());
    payload.put("catalogEventId", EVENT_ID.toString());
    payload.put("orgId", ORG_ID.toString());
    payload.put("sessionId", SESSION_ID.toString());
    payload.put("sessionNo", 1);
    payload.put("sessionStartAt", "2026-12-24T12:00:00Z");
    payload.put("paymentTransactionId", PAYMENT_TX_ID.toString());
    payload.put("subtotalAmount", subtotalAmount);
    payload.put("organizerDiscountAmount", 0L);
    payload.put("platformDiscountAmount", 0L);
    payload.put("payableAmount", payableAmount);
    payload.put("platformFeeRateBp", 500);
    payload.put("platformFeeAmount", 75_000L);
    payload.put("gatewayPaymentFeeAmount", 20_000L);
    payload.put("feeConfigVersion", "finance-v1");
    payload.put("currency", "VND");
    payload.put("paidAt", "2026-11-20T08:05:00Z");
    payload.put(
        "items",
        List.of(
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_VIP.toString(),
                "ticketTypeName", "VIP",
                "quantity", 1,
                "listPrice", 500_000L,
                "salePrice", 500_000L,
                "discountAllocated", 0L,
                "paidPrice", 500_000L,
                "platformFeeAmount", 25_000L),
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_VIP.toString(),
                "ticketTypeName", "VIP",
                "quantity", 1,
                "listPrice", 500_000L,
                "salePrice", 500_000L,
                "discountAllocated", 0L,
                "paidPrice", 500_000L,
                "platformFeeAmount", 25_000L),
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_GA.toString(),
                "ticketTypeName", "GA",
                "quantity", 1,
                "listPrice", 500_000L,
                "salePrice", 500_000L,
                "discountAllocated", 0L,
                "paidPrice", 500_000L,
                "platformFeeAmount", 25_000L)));
    return wrapEnvelope(eventId, "ORDER_PAID", "booking-service", payload);
  }

  private String buildOrderCancelledEnvelope(
      UUID eventId,
      UUID orderId,
      boolean wasPaid,
      String reason,
      long payableAmount,
      long refundedAmount,
      long retainedAmount,
      long gatewayRefundFee)
      throws Exception {
    Map<String, Object> payload = new HashMap<>();
    payload.put("orderId", orderId.toString());
    payload.put("catalogEventId", EVENT_ID.toString());
    payload.put("orgId", ORG_ID.toString());
    payload.put("sessionId", SESSION_ID.toString());
    payload.put("orderStatus", "CANCELLED");
    payload.put("refundStatus", wasPaid && refundedAmount > 0 ? "PARTIALLY_REFUNDED" : "NONE");
    payload.put("cancellationReasonType", reason);
    payload.put("wasPaid", wasPaid);
    payload.put("orderCancellationId", wasPaid ? UUID.randomUUID().toString() : null);
    payload.put("refundId", wasPaid && refundedAmount > 0 ? UUID.randomUUID().toString() : null);
    payload.put("payableAmount", payableAmount);
    payload.put("refundedAmount", refundedAmount);
    payload.put("retainedAmount", retainedAmount);
    payload.put("platformFeeAmount", wasPaid ? 75_000L : null);
    payload.put("gatewayPaymentFeeAmount", wasPaid ? 20_000L : null);
    payload.put("gatewayRefundFeeAmount", wasPaid ? gatewayRefundFee : null);
    payload.put("feeConfigVersion", wasPaid ? "finance-v1" : null);
    payload.put("currency", "VND");
    payload.put("cancelledAt", "2026-11-22T09:00:00Z");
    payload.put(
        "items",
        List.of(
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_VIP.toString(),
                "seatType", "GA"),
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_VIP.toString(),
                "seatType", "GA"),
            Map.of(
                "orderItemId", UUID.randomUUID().toString(),
                "ticketTypeId", TICKET_CLASS_GA.toString(),
                "seatType", "GA")));
    return wrapEnvelope(eventId, "ORDER_CANCELLED", "booking-service", payload);
  }

  private String buildOrganizerRefundCompletedEnvelope(
      UUID eventId, UUID orderId, String reasonType) throws Exception {
    Map<String, Object> payload = new HashMap<>();
    payload.put("orderId", orderId.toString());
    payload.put("catalogEventId", EVENT_ID.toString());
    payload.put("orgId", ORG_ID.toString());
    payload.put("sessionId", SESSION_ID.toString());
    payload.put("orderStatus", "PAID");
    payload.put("refundStatus", "FULLY_REFUNDED");
    payload.put("refundIds", List.of(UUID.randomUUID().toString()));
    payload.put("refundRequestId", UUID.randomUUID().toString());
    payload.put("refundBatchId", UUID.randomUUID().toString());
    payload.put("reasonType", reasonType);
    payload.put("sourceType", "ORGANIZER_REFUND");
    payload.put("targetRefundAmount", 1_500_000L);
    payload.put("previousRefundedAmount", 0L);
    payload.put("additionalRefundedAmount", 1_500_000L);
    payload.put("totalRefundedAmount", 1_500_000L);
    payload.put("gatewayPaymentFeeAmount", 20_000L);
    payload.put("gatewayRefundFeeTotalAmount", 15_000L);
    payload.put("feeConfigVersion", "finance-v1");
    payload.put("currency", "VND");
    payload.put("completedAt", "2026-11-25T10:15:00Z");
    return wrapEnvelope(eventId, "ORGANIZER_ORDER_REFUND_COMPLETED", "booking-service", payload);
  }

  private String buildTicketsIssuedEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.of(
            "orderId", ORDER_ID.toString(),
            "catalogEventId", EVENT_ID.toString(),
            "sessionId", SESSION_ID.toString(),
            "issuedAt", "2026-11-20T08:05:03Z",
            "tickets",
                List.of(
                    Map.of(
                        "ticketId",
                        UUID.randomUUID().toString(),
                        "orderItemId",
                        UUID.randomUUID().toString(),
                        "ticketTypeName",
                        "VIP",
                        "status",
                        "VALID"),
                    Map.of(
                        "ticketId",
                        UUID.randomUUID().toString(),
                        "orderItemId",
                        UUID.randomUUID().toString(),
                        "ticketTypeName",
                        "GA",
                        "status",
                        "VALID")));
    return wrapEnvelope(eventId, "TICKETS_ISSUED", "ticketing-service", payload);
  }

  private String buildTicketCheckedInEnvelope(UUID eventId) throws Exception {
    Map<String, Object> payload =
        Map.of(
            "scanId", UUID.randomUUID().toString(),
            "ticketId", UUID.randomUUID().toString(),
            "orderId", ORDER_ID.toString(),
            "catalogEventId", EVENT_ID.toString(),
            "sessionId", SESSION_ID.toString(),
            "staffAccountId", UUID.randomUUID().toString(),
            "method", "QR_SCAN",
            "scannedAt", "2026-11-27T07:30:00Z",
            "syncedFromOffline", false);
    return wrapEnvelope(eventId, "TICKET_CHECKED_IN", "ticketing-service", payload);
  }

  private String wrapEnvelope(
      UUID eventId, String eventType, String producer, Map<String, Object> payload)
      throws Exception {
    JsonNode payloadNode = objectMapper.valueToTree(payload);
    EventEnvelope envelope =
        new EventEnvelope(eventId, eventType, 1, FIXED_NOW, producer, null, null, payloadNode);
    return objectMapper.writeValueAsString(envelope);
  }

  private static final class InMemoryInboxService implements InboxService {
    private final Set<String> processed = new HashSet<>();

    @Override
    public boolean processOnce(
        String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler) {
      String key = consumer + ":" + envelope.eventId();
      if (!processed.add(key)) {
        return false;
      }
      try {
        handler.accept(envelope);
        return true;
      } catch (RuntimeException ex) {
        processed.remove(key);
        throw ex;
      }
    }

    @Override
    public boolean markProcessed(String consumer, UUID eventId, String eventType) {
      return processed.add(consumer + ":" + eventId);
    }
  }

  private static final class InMemoryFactStore {
    private final List<SettlementFinancialFact> facts = new ArrayList<>();

    private SettlementFinancialFactRepository proxy() {
      return (SettlementFinancialFactRepository)
          Proxy.newProxyInstance(
              SettlementFinancialFactRepository.class.getClassLoader(),
              new Class<?>[] {SettlementFinancialFactRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String methodName, Object[] args) {
      return switch (methodName) {
        case "existsByOrderIdAndFactType" -> {
          UUID orderId = (UUID) args[0];
          SettlementFinancialFact.Type type = (SettlementFinancialFact.Type) args[1];
          yield facts.stream()
              .anyMatch(f -> f.getOrderId().equals(orderId) && f.getFactType() == type);
        }
        case "findByOrderIdAndFactType" -> {
          UUID orderId = (UUID) args[0];
          SettlementFinancialFact.Type type = (SettlementFinancialFact.Type) args[1];
          yield facts.stream()
              .filter(f -> f.getOrderId().equals(orderId) && f.getFactType() == type)
              .findFirst();
        }
        case "save" -> {
          SettlementFinancialFact fact = (SettlementFinancialFact) args[0];
          if (fact.getId() == null) {
            fact.setId(UUID.randomUUID());
          }
          facts.add(fact);
          yield fact;
        }
        default -> throw new UnsupportedOperationException("Unexpected call: " + methodName);
      };
    }
  }

  private static final class InMemoryEventSalesDailyStore {
    private final Map<EventSalesDaily.Id, EventSalesDaily> rows = new HashMap<>();

    private EventSalesDailyRepository proxy() {
      return (EventSalesDailyRepository)
          Proxy.newProxyInstance(
              EventSalesDailyRepository.class.getClassLoader(),
              new Class<?>[] {EventSalesDailyRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String methodName, Object[] args) {
      return switch (methodName) {
        case "upsertSalesDelta" -> {
          EventSalesDaily.Id id =
              new EventSalesDaily.Id((UUID) args[0], (UUID) args[1], (LocalDate) args[2]);
          String className = (String) args[3];
          int soldDelta = (Integer) args[4];
          long grossDelta = (Long) args[5];
          long netDelta = (Long) args[6];
          String currency = (String) args[7];
          Instant updatedAt = (Instant) args[8];
          EventSalesDaily existing =
              rows.computeIfAbsent(
                  id,
                  ignored ->
                      EventSalesDaily.builder()
                          .id(id)
                          .ticketClassName(className)
                          .ticketsSold(0)
                          .ticketsRefunded(0)
                          .grossAmount(0L)
                          .refundedAmount(0L)
                          .netAmount(0L)
                          .currency(currency)
                          .build());
          if (className != null) {
            existing.setTicketClassName(className);
          }
          existing.setTicketsSold(existing.getTicketsSold() + soldDelta);
          existing.setGrossAmount(existing.getGrossAmount() + grossDelta);
          existing.setNetAmount(existing.getNetAmount() + netDelta);
          existing.setUpdatedAt(updatedAt);
          yield null;
        }
        case "upsertRefundDelta" -> {
          EventSalesDaily.Id id =
              new EventSalesDaily.Id((UUID) args[0], (UUID) args[1], (LocalDate) args[2]);
          int refundedDelta = (Integer) args[3];
          long refundedAmountDelta = (Long) args[4];
          String currency = (String) args[5];
          Instant updatedAt = (Instant) args[6];
          EventSalesDaily existing =
              rows.computeIfAbsent(
                  id,
                  ignored ->
                      EventSalesDaily.builder()
                          .id(id)
                          .ticketsSold(0)
                          .ticketsRefunded(0)
                          .grossAmount(0L)
                          .refundedAmount(0L)
                          .netAmount(0L)
                          .currency(currency)
                          .build());
          existing.setTicketsRefunded(existing.getTicketsRefunded() + refundedDelta);
          existing.setRefundedAmount(existing.getRefundedAmount() + refundedAmountDelta);
          existing.setNetAmount(existing.getNetAmount() - refundedAmountDelta);
          existing.setUpdatedAt(updatedAt);
          yield null;
        }
        default -> throw new UnsupportedOperationException("Unexpected call: " + methodName);
      };
    }
  }

  private static final class InMemoryPlatformDailyStore {
    private final Map<LocalDate, PlatformDailyStat> rows = new HashMap<>();

    private PlatformDailyStatRepository proxy() {
      return (PlatformDailyStatRepository)
          Proxy.newProxyInstance(
              PlatformDailyStatRepository.class.getClassLoader(),
              new Class<?>[] {PlatformDailyStatRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String methodName, Object[] args) {
      return switch (methodName) {
        case "upsertOrderPaidDelta" -> {
          LocalDate reportDate = (LocalDate) args[0];
          long gmvDelta = (Long) args[1];
          long feeDelta = (Long) args[2];
          int ordersDelta = (Integer) args[3];
          int soldDelta = (Integer) args[4];
          Instant updatedAt = (Instant) args[5];
          PlatformDailyStat stat =
              rows.computeIfAbsent(
                  reportDate,
                  ignored ->
                      PlatformDailyStat.builder()
                          .reportDate(reportDate)
                          .gmv(0L)
                          .platformFeeRevenue(0L)
                          .totalOrders(0)
                          .ticketsSold(0)
                          .ticketsRefunded(0)
                          .newOrganizersCount(0)
                          .newEventsCount(0)
                          .build());
          stat.setGmv(stat.getGmv() + gmvDelta);
          stat.setPlatformFeeRevenue(stat.getPlatformFeeRevenue() + feeDelta);
          stat.setTotalOrders(stat.getTotalOrders() + ordersDelta);
          stat.setTicketsSold(stat.getTicketsSold() + soldDelta);
          stat.setUpdatedAt(updatedAt);
          yield null;
        }
        case "upsertRefundDelta" -> {
          LocalDate reportDate = (LocalDate) args[0];
          int refundedDelta = (Integer) args[1];
          Instant updatedAt = (Instant) args[2];
          PlatformDailyStat stat =
              rows.computeIfAbsent(
                  reportDate,
                  ignored ->
                      PlatformDailyStat.builder()
                          .reportDate(reportDate)
                          .gmv(0L)
                          .platformFeeRevenue(0L)
                          .totalOrders(0)
                          .ticketsSold(0)
                          .ticketsRefunded(0)
                          .newOrganizersCount(0)
                          .newEventsCount(0)
                          .build());
          stat.setTicketsRefunded(stat.getTicketsRefunded() + refundedDelta);
          stat.setUpdatedAt(updatedAt);
          yield null;
        }
        default -> throw new UnsupportedOperationException("Unexpected call: " + methodName);
      };
    }
  }

  private static final class InMemorySessionCheckinStore {
    private final Map<UUID, SessionCheckinStat> rows = new HashMap<>();

    private SessionCheckinStatRepository proxy() {
      return (SessionCheckinStatRepository)
          Proxy.newProxyInstance(
              SessionCheckinStatRepository.class.getClassLoader(),
              new Class<?>[] {SessionCheckinStatRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String methodName, Object[] args) {
      return switch (methodName) {
        case "upsertTicketsIssuedDelta" -> {
          UUID sessionId = (UUID) args[0];
          UUID eventId = (UUID) args[1];
          int delta = (Integer) args[2];
          Instant updatedAt = (Instant) args[3];
          SessionCheckinStat stat =
              rows.computeIfAbsent(
                  sessionId,
                  ignored ->
                      SessionCheckinStat.builder()
                          .sessionId(sessionId)
                          .eventId(eventId)
                          .totalTickets(0)
                          .checkedInTickets(0)
                          .build());
          stat.setTotalTickets(stat.getTotalTickets() + delta);
          stat.setUpdatedAt(updatedAt);
          yield null;
        }
        case "decrementTotalTickets" -> {
          UUID sessionId = (UUID) args[0];
          int delta = (Integer) args[1];
          Instant updatedAt = (Instant) args[2];
          SessionCheckinStat stat = rows.get(sessionId);
          if (stat != null) {
            stat.setTotalTickets(Math.max(stat.getTotalTickets() - delta, 0));
            stat.setUpdatedAt(updatedAt);
          }
          yield null;
        }
        case "upsertTicketCheckedInDelta" -> {
          UUID sessionId = (UUID) args[0];
          UUID eventId = (UUID) args[1];
          int delta = (Integer) args[2];
          Instant updatedAt = (Instant) args[3];
          SessionCheckinStat stat =
              rows.computeIfAbsent(
                  sessionId,
                  ignored ->
                      SessionCheckinStat.builder()
                          .sessionId(sessionId)
                          .eventId(eventId)
                          .totalTickets(0)
                          .checkedInTickets(0)
                          .build());
          stat.setCheckedInTickets(stat.getCheckedInTickets() + delta);
          stat.setUpdatedAt(updatedAt);
          yield null;
        }
        default -> throw new UnsupportedOperationException("Unexpected call: " + methodName);
      };
    }
  }
}
