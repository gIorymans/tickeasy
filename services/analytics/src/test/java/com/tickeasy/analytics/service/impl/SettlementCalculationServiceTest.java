package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.grpc.BookingSettlementEligibilityPort;
import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.CatalogRefundCheckPort;
import com.tickeasy.analytics.grpc.OrganizationDirectoryPort;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementLine;
import com.tickeasy.analytics.model.entity.SystemParameter;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementApprovalRevocationRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementLineRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.repository.SystemParameterRepository;
import com.tickeasy.analytics.service.SettlementParameterValuesReader;
import com.tickeasy.analytics.service.support.SettlementNameResolver;
import com.tickeasy.analytics.service.support.SettlementNumberGenerator;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class SettlementCalculationServiceTest {

  private static final UUID EVENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID SESSION_1 = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID SESSION_2 = UUID.fromString("33333333-3333-4333-8333-333333333334");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");
  private static final Instant FRIDAY_SESSION_END = Instant.parse("2026-11-27T10:00:00Z");

  private InMemoryState state;
  private FakeCatalogEventPort catalogEventPort;
  private FakeOrganizationDirectoryPort organizationDirectoryPort;
  private FakeBookingEligibilityPort bookingEligibilityPort;
  private FakeCatalogRefundCheckPort catalogRefundCheckPort;
  private SystemParameterRepository parameterRepository;
  private SettlementCalculationServiceImpl service;

  @BeforeEach
  void setUp() {
    state = new InMemoryState();
    catalogEventPort = new FakeCatalogEventPort(state.callOrder);
    organizationDirectoryPort = new FakeOrganizationDirectoryPort(state.callOrder);
    bookingEligibilityPort = new FakeBookingEligibilityPort();
    catalogRefundCheckPort = new FakeCatalogRefundCheckPort();
    parameterRepository = mock(SystemParameterRepository.class);
    when(parameterRepository.findByParameterGroup("settlement"))
        .thenAnswer(ignored -> List.copyOf(state.parameters));
    EventSalesDailyRepository salesDailyRepository = mock(EventSalesDailyRepository.class);
    when(salesDailyRepository.findByIdEventIdOrderByIdSalesDateAscIdTicketClassIdAsc(EVENT_ID))
        .thenAnswer(ignored -> List.copyOf(state.salesDaily));
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    SettlementOutboxPublisher outboxPublisher =
        new SettlementOutboxPublisher(state.outboxWriter, clock);

    service =
        new SettlementCalculationServiceImpl(
            state.settlementProxy(),
            state.factProxy(),
            state.lineProxy(),
            state.holdProxy(),
            state.payoutProxy(),
            state.revocationProxy(),
            state.debtProxy(),
            state.debtPaymentProxy(),
            catalogEventPort,
            bookingEligibilityPort,
            catalogRefundCheckPort,
            outboxPublisher,
            immediateTransactionTemplate(state.callOrder),
            new SettlementParameterValuesReader(parameterRepository),
            new SettlementNumberGenerator(state.settlementProxy()),
            new SettlementNameResolver(catalogEventPort, organizationDirectoryPort),
            salesDailyRepository,
            clock);
  }

  @Test
  void calculateOrderPaidWithPlatformSubsidyCreditsOrganizerBaseAndEmitsCalculated() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(
            orderId,
            SESSION_1,
            1_000_000L,
            50_000L,
            100_000L,
            850_000L,
            100_000L,
            50_000L,
            15_000L));

    Optional<Settlement> result = service.calculateForEvent(EVENT_ID, FIXED_NOW.plusSeconds(86400));

    assertThat(result).isPresent();
    Settlement settlement = result.get();
    assertThat(settlement.getStatus()).isEqualTo(Settlement.Status.CALCULATED);
    assertThat(settlement.getGrossAmount()).isEqualTo(1_000_000L);
    assertThat(settlement.getPlatformSubsidyAmount()).isEqualTo(100_000L);
    assertThat(settlement.getPlatformFeeAmount()).isEqualTo(50_000L);
    assertThat(settlement.getGatewayFeeAmount()).isEqualTo(15_000L);
    assertThat(settlement.getOrganizerReceivableAmount()).isEqualTo(885_000L);
    assertThat(settlement.getOrganizerLiabilityAmount()).isZero();
    assertThat(settlement.getOrgNetAmount()).isEqualTo(885_000L);
    assertThat(settlement.getDebtAmount()).isZero();
    assertThat(state.debts).isEmpty();
    assertThat(state.lines)
        .extracting(SettlementLine::getItemType)
        .containsExactlyInAnyOrder(
            SettlementLine.Type.TICKET_SALE,
            SettlementLine.Type.ORGANIZER_FUNDED_DISCOUNT,
            SettlementLine.Type.PLATFORM_FUNDED_DISCOUNT,
            SettlementLine.Type.PLATFORM_MARKETING_SUBSIDY,
            SettlementLine.Type.PLATFORM_FEE,
            SettlementLine.Type.GATEWAY_PAYMENT_FEE);
    assertThat(state.outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("SETTLEMENT_CALCULATED");
    assertLinesMatchBalance(settlement);
  }

  @Test
  void subsidyLineEqualsSettlementSubsidyAndSkipsCancelledOrders() {
    UUID cancelledOrder = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(),
            SESSION_1,
            1_000_000L,
            0L,
            100_000L,
            900_000L,
            100_000L,
            50_000L,
            15_000L));
    state.facts.add(
        orderPaidFact(
            cancelledOrder, SESSION_1, 500_000L, 0L, 40_000L, 460_000L, 40_000L, 25_000L, 8_000L));
    state.facts.add(
        orderCancelledFact(
            cancelledOrder, SESSION_1, 500_000L, 400_000L, 100_000L, 25_000L, 8_000L, 3_000L));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getPlatformSubsidyAmount()).isEqualTo(100_000L);
    assertThat(subsidyLineTotal(settlement)).isEqualTo(100_000L);
    assertLinesMatchBalance(settlement);
  }

  @Test
  void subsidyLineFollowsPlatformDiscountSoLinesReconcileWithOrganizerBalance() {
    // Organizer base is payable + platform_discount (organizer-settlement-flow 2.2), so the
    // subsidy line offsets PLATFORM_FUNDED_DISCOUNT and the lines keep summing to the balance.
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(),
            SESSION_1,
            1_000_000L,
            0L,
            100_000L,
            900_000L,
            60_000L,
            50_000L,
            15_000L));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(subsidyLineTotal(settlement)).isEqualTo(settlement.getPlatformDiscountAmount());
    assertLinesMatchBalance(settlement);
  }

  private long subsidyLineTotal(Settlement settlement) {
    return state.lines.stream()
        .filter(line -> line.getSettlementId().equals(settlement.getId()))
        .filter(line -> line.getItemType() == SettlementLine.Type.PLATFORM_MARKETING_SUBSIDY)
        .mapToLong(SettlementLine::getAmount)
        .sum();
  }

  @Test
  void calculateForEventAssignsSettlementNumberAndSnapshotsNames() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getSettlementNumber()).isEqualTo("STL-202611-0001");
    assertThat(settlement.getEventNameVi()).isEqualTo("Su kien");
    assertThat(settlement.getEventNameEn()).isEqualTo("Event");
    assertThat(settlement.getOrganizerName()).isEqualTo("Organizer");
    assertThat(catalogEventPort.listEventsCalls).isEqualTo(1);
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isEqualTo(1);
  }

  @Test
  void recalculationKeepsSnapshotNamesAndSettlementNumber() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    catalogEventPort.nameVi = "Ten moi";
    catalogEventPort.nameEn = "New name";
    organizationDirectoryPort.displayName = "New organizer";

    Settlement recalculated = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(recalculated.getSettlementNumber()).isEqualTo(first.getSettlementNumber());
    assertThat(recalculated.getEventNameVi()).isEqualTo("Su kien");
    assertThat(recalculated.getEventNameEn()).isEqualTo("Event");
    assertThat(recalculated.getOrganizerName()).isEqualTo("Organizer");
    assertThat(catalogEventPort.listEventsCalls).isEqualTo(1);
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isEqualTo(1);
  }

  @Test
  void recalculationFillsMissingNamesFromPorts() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    first.setEventNameVi(null);
    first.setEventNameEn(null);
    first.setOrganizerName(null);
    organizationDirectoryPort.available = false;

    Settlement recalculated = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(recalculated.getSettlementNumber()).isEqualTo(first.getSettlementNumber());
    assertThat(recalculated.getEventNameVi()).isEqualTo("Su kien");
    assertThat(recalculated.getEventNameEn()).isEqualTo("Event");
    assertThat(recalculated.getOrganizerName()).isNull();
  }

  @Test
  void calculateForEventStillSavesWhenNamePortsAreUnavailable() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    catalogEventPort.namesAvailable = false;
    organizationDirectoryPort.available = false;

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getSettlementNumber()).isEqualTo("STL-202611-0001");
    assertThat(settlement.getEventNameVi()).isNull();
    assertThat(settlement.getEventNameEn()).isNull();
    assertThat(settlement.getOrganizerName()).isNull();
  }

  @Test
  void resolvesNamesBeforeHoldingSettlementRowLock() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));

    service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(state.callOrder).containsSubsequence("catalogNames", "identityNames", "rowLock");
  }

  @Test
  void recalculationResolvesMissingNamesBeforeHoldingSettlementRowLock() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    first.setEventNameVi(null);
    first.setEventNameEn(null);
    first.setOrganizerName(null);
    state.callOrder.clear();

    Settlement recalculated = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(state.callOrder).containsSubsequence("catalogNames", "identityNames", "rowLock");
    assertThat(recalculated.getEventNameVi()).isEqualTo("Su kien");
    assertThat(recalculated.getOrganizerName()).isEqualTo("Organizer");
  }

  @Test
  void paidSettlementSkippedForRecalculationDoesNotResolveNames() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    first.setStatus(Settlement.Status.PAID);
    first.setEventNameVi(null);
    int catalogCalls = catalogEventPort.listEventsCalls;
    int identityCalls = organizationDirectoryPort.findDisplayNameCalls;

    Settlement skipped = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(skipped).isSameAs(first);
    assertThat(catalogEventPort.listEventsCalls).isEqualTo(catalogCalls);
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isEqualTo(identityCalls);
  }

  @Test
  void partiallyPaidSettlementSkippedForRecalculationDoesNotResolveNames() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    first.setStatus(Settlement.Status.PARTIALLY_PAID);
    first.setEventNameVi(null);
    int catalogCalls = catalogEventPort.listEventsCalls;
    int identityCalls = organizationDirectoryPort.findDisplayNameCalls;

    Settlement skipped = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(skipped).isSameAs(first);
    assertThat(skipped.getEventNameVi()).isNull();
    assertThat(catalogEventPort.listEventsCalls).isEqualTo(catalogCalls);
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isEqualTo(identityCalls);
  }

  @Test
  void resolutionHappensBeforeTheTransactionOpens() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));

    service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(state.callOrder)
        .containsSubsequence("catalogNames", "identityNames", "txBegin", "rowLock");
  }

  @Test
  void calculateForEventWithResolvedNamesDoesNotCallNamePorts() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));

    Settlement settlement =
        service
            .calculateForEvent(
                EVENT_ID,
                null,
                new SettlementNameResolver.SettlementNames("Pre vi", "Pre en", "Pre org"))
            .orElseThrow();

    assertThat(settlement.getEventNameVi()).isEqualTo("Pre vi");
    assertThat(settlement.getEventNameEn()).isEqualTo("Pre en");
    assertThat(settlement.getOrganizerName()).isEqualTo("Pre org");
    assertThat(catalogEventPort.listEventsCalls).isZero();
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isZero();
  }

  @Test
  void settlementWithRecordedPayoutDoesNotResolveNamesBeforeRecalculation() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 15_000L));
    Settlement first = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    first.setEventNameVi(null);
    first.setEventNameEn(null);
    first.setOrganizerName(null);
    state.payoutAmount = 100_000L;
    int catalogCalls = catalogEventPort.listEventsCalls;
    int identityCalls = organizationDirectoryPort.findDisplayNameCalls;

    Settlement skipped = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(skipped).isSameAs(first);
    assertThat(catalogEventPort.listEventsCalls).isEqualTo(catalogCalls);
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isEqualTo(identityCalls);
  }

  @Test
  void settlementWithPaidDebtDoesNotResolveNamesBeforeRecalculation() {
    UUID settlementId = UUID.randomUUID();
    state.settlements.add(
        Settlement.builder()
            .id(settlementId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .orgNetAmount(0L)
            .debtAmount(35_000L)
            .build());
    state.debts.add(
        OrganizerDebt.builder()
            .id(UUID.randomUUID())
            .settlementId(settlementId)
            .orgId(ORG_ID)
            .eventId(EVENT_ID)
            .amount(35_000L)
            .currency("VND")
            .reason(OrganizerDebt.Reason.BUYER_CANCELLATION_FEE_SHORTFALL)
            .status(OrganizerDebt.Status.PAID)
            .build());
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));

    service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(catalogEventPort.listEventsCalls).isZero();
    assertThat(organizationDirectoryPort.findDisplayNameCalls).isZero();
  }

  @Test
  void calculateBuyerCancellationWithRetentionAboveFeesLeavesPositiveReceivable() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_500_000L, 0L, 0L, 1_500_000L, 0L, 75_000L, 20_000L));
    state.facts.add(
        orderCancelledFact(
            orderId, SESSION_1, 1_500_000L, 1_050_000L, 450_000L, 75_000L, 20_000L, 10_000L));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getOrganizerReceivableAmount()).isEqualTo(345_000L);
    assertThat(settlement.getOrganizerLiabilityAmount()).isZero();
    assertThat(settlement.getOrgNetAmount()).isEqualTo(345_000L);
    assertThat(settlement.getDebtAmount()).isZero();
    assertThat(settlement.getRefundedAmount()).isEqualTo(1_050_000L);
    assertThat(state.debts).isEmpty();
    assertLinesMatchBalance(settlement);
  }

  @Test
  void calculateBuyerCancellationFeeShortfallCreatesDebtWithBuyerShortfallReason() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_500_000L, 0L, 0L, 1_500_000L, 0L, 75_000L, 20_000L));
    state.facts.add(
        orderCancelledFact(
            orderId, SESSION_1, 1_500_000L, 1_450_000L, 50_000L, 75_000L, 20_000L, 10_000L));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getOrganizerReceivableAmount()).isZero();
    assertThat(settlement.getOrganizerLiabilityAmount()).isEqualTo(55_000L);
    assertThat(settlement.getOrgNetAmount()).isZero();
    assertThat(settlement.getDebtAmount()).isEqualTo(55_000L);
    assertThat(state.debts).hasSize(1);
    OrganizerDebt debt = state.debts.get(0);
    assertThat(debt.getAmount()).isEqualTo(55_000L);
    assertThat(debt.getReason()).isEqualTo(OrganizerDebt.Reason.BUYER_CANCELLATION_FEE_SHORTFALL);
    assertThat(debt.getStatus()).isEqualTo(OrganizerDebt.Status.UNPAID);
    assertThat(state.outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("ORGANIZER_DEBT_CREATED", "SETTLEMENT_CALCULATED");
    @SuppressWarnings("unchecked")
    Map<String, Object> debtPayload = (Map<String, Object>) state.outboxMessages.get(0).payload();
    assertThat(debtPayload)
        .containsEntry("debtId", debt.getId())
        .containsEntry("settlementId", settlement.getId())
        .containsEntry("orgId", ORG_ID)
        .containsEntry("catalogEventId", EVENT_ID)
        .containsEntry("amount", 55_000L)
        .containsEntry("currency", "VND")
        .containsEntry("reason", "BUYER_CANCELLATION_FEE_SHORTFALL")
        .containsEntry("createdAt", FIXED_NOW);
    assertLinesMatchBalance(settlement);
  }

  @Test
  void calculateOrganizerRefundOverridesBuyerCancelAndOffsetsAcrossOrders() {
    UUID cancelledByOrganizerOrderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(
            cancelledByOrganizerOrderId,
            SESSION_1,
            1_000_000L,
            0L,
            0L,
            1_000_000L,
            0L,
            50_000L,
            20_000L));
    state.facts.add(
        orderCancelledFact(
            cancelledByOrganizerOrderId,
            SESSION_1,
            1_000_000L,
            700_000L,
            300_000L,
            50_000L,
            20_000L,
            10_000L));
    state.facts.add(
        organizerRefundFact(
            cancelledByOrganizerOrderId, SESSION_1, 1_000_000L, 1_000_000L, 20_000L, 15_000L));

    UUID keptOrderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(keptOrderId, SESSION_2, 200_000L, 0L, 0L, 200_000L, 0L, 10_000L, 5_000L));

    Settlement positivePayout = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    assertThat(positivePayout.getOrganizerReceivableAmount()).isEqualTo(185_000L);
    assertThat(positivePayout.getOrganizerLiabilityAmount()).isEqualTo(35_000L);
    assertThat(positivePayout.getOrgNetAmount()).isEqualTo(150_000L);
    assertThat(positivePayout.getDebtAmount()).isZero();
    assertThat(state.debts).isEmpty();
    assertLinesMatchBalance(positivePayout);

    state.facts.clear();
    state.settlements.clear();
    state.lines.clear();
    state.outboxMessages.clear();
    state.facts.add(
        orderPaidFact(
            cancelledByOrganizerOrderId,
            SESSION_1,
            1_000_000L,
            0L,
            0L,
            1_000_000L,
            0L,
            50_000L,
            20_000L));
    state.facts.add(
        orderCancelledFact(
            cancelledByOrganizerOrderId,
            SESSION_1,
            1_000_000L,
            700_000L,
            300_000L,
            50_000L,
            20_000L,
            10_000L));
    state.facts.add(
        organizerRefundFact(
            cancelledByOrganizerOrderId, SESSION_1, 1_000_000L, 1_000_000L, 20_000L, 15_000L));
    state.facts.add(
        orderPaidFact(keptOrderId, SESSION_2, 25_000L, 0L, 0L, 25_000L, 0L, 2_000L, 3_000L));

    Settlement netDebt = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    assertThat(netDebt.getOrganizerReceivableAmount()).isEqualTo(20_000L);
    assertThat(netDebt.getOrganizerLiabilityAmount()).isEqualTo(35_000L);
    assertThat(netDebt.getOrgNetAmount()).isZero();
    assertThat(netDebt.getDebtAmount()).isEqualTo(15_000L);
    assertThat(state.debts).hasSize(1);
    assertThat(state.debts.get(0).getReason())
        .isEqualTo(OrganizerDebt.Reason.EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION);
    assertLinesMatchBalance(netDebt);
  }

  @Test
  void calculateSystemRefundCompletedContributesZeroToRevenueFeesAndDebt() {
    UUID orderId = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(orderId, SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 20_000L));
    state.facts.add(
        SettlementFinancialFact.builder()
            .id(UUID.randomUUID())
            .sourceEventId(UUID.randomUUID())
            .factType(SettlementFinancialFact.Type.SYSTEM_REFUND_COMPLETED)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .sessionId(SESSION_1)
            .sessionName("Session")
            .sessionStartAt(FIXED_NOW.minusSeconds(10800))
            .orderId(orderId)
            .grossAmount(1_000_000L)
            .organizerDiscountAmount(0L)
            .platformDiscountAmount(0L)
            .payableAmount(1_000_000L)
            .platformSubsidyAmount(0L)
            .platformFeeAmount(0L)
            .gatewayPaymentFeeAmount(20_000L)
            .refundedAmount(1_000_000L)
            .retainedAmount(0L)
            .gatewayRefundFeeAmount(15_000L)
            .organizerLiabilityAmount(0L)
            .feeConfigVersion("v1")
            .currency("VND")
            .occurredAt(FIXED_NOW.minusSeconds(2000))
            .build());

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(settlement.getGrossAmount()).isZero();
    assertThat(settlement.getGatewayFeeAmount()).isZero();
    assertThat(settlement.getOrganizerReceivableAmount()).isZero();
    assertThat(settlement.getOrganizerLiabilityAmount()).isZero();
    assertThat(settlement.getOrgNetAmount()).isZero();
    assertThat(settlement.getDebtAmount()).isZero();
    assertThat(state.debts).isEmpty();
    assertThat(state.lines).isEmpty();
    assertLinesMatchBalance(settlement);
  }

  @Test
  void recalculateApprovedSettlementWritesAuditRevocationAndClearsApproval() {
    UUID approverId = UUID.randomUUID();
    Instant approvedAt = FIXED_NOW.minusSeconds(1800);
    Settlement existing =
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.APPROVED)
            .approvedBy(approverId)
            .finalizedAt(approvedAt)
            .orgNetAmount(500_000L)
            .build();
    state.settlements.add(existing);
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 10_000L));

    Settlement recalculated = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(recalculated.getStatus()).isEqualTo(Settlement.Status.CALCULATED);
    assertThat(recalculated.getApprovedBy()).isNull();
    assertThat(recalculated.getFinalizedAt()).isNull();
    assertThat(state.revocations).hasSize(1);
    SettlementApprovalRevocation audit = state.revocations.get(0);
    assertThat(audit.getSettlementId()).isEqualTo(existing.getId());
    assertThat(audit.getApprovedBy()).isEqualTo(approverId);
    assertThat(audit.getApprovedAt()).isEqualTo(approvedAt);
    assertThat(audit.getRevokedAt()).isEqualTo(FIXED_NOW);
    assertThat(audit.getRevokeReason()).isEqualTo("SETTLEMENT_RECALCULATED");
    assertThat(audit.getRefundRequestId()).isNull();
  }

  @Test
  void recalculateSkipsWhenDebtPaidOrPendingVerificationAndRemovesClearedUnpaidDebt() {
    UUID settlementId = UUID.randomUUID();
    UUID debtId = UUID.randomUUID();
    state.settlements.add(
        Settlement.builder()
            .id(settlementId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .orgNetAmount(0L)
            .debtAmount(35_000L)
            .build());
    state.debts.add(
        OrganizerDebt.builder()
            .id(debtId)
            .settlementId(settlementId)
            .orgId(ORG_ID)
            .eventId(EVENT_ID)
            .amount(35_000L)
            .currency("VND")
            .reason(OrganizerDebt.Reason.EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION)
            .status(OrganizerDebt.Status.UNPAID)
            .build());
    state.debtPayments.add(
        OrganizerDebtPayment.builder()
            .id(UUID.randomUUID())
            .debtId(debtId)
            .amount(35_000L)
            .status(OrganizerDebtPayment.Status.PENDING_VERIFICATION)
            .build());
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));

    Settlement skippedPending = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    assertThat(skippedPending.getDebtAmount()).isEqualTo(35_000L);
    assertThat(state.outboxMessages).isEmpty();

    state.debtPayments.clear();
    Settlement clearedDebt = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    assertThat(clearedDebt.getOrgNetAmount()).isEqualTo(465_000L);
    assertThat(clearedDebt.getDebtAmount()).isZero();
    assertThat(state.debts).isEmpty();
  }

  @Test
  void calculateSkipsWhenSettlementAlreadyPaidOrPartiallyPaid() {
    UUID existingId = UUID.randomUUID();
    Settlement existing =
        Settlement.builder()
            .id(existingId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.PARTIALLY_PAID)
            .orgNetAmount(500_000L)
            .build();
    state.settlements.add(existing);
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 1_000_000L, 0L, 0L, 1_000_000L, 0L, 50_000L, 10_000L));

    Settlement returned = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(returned.getStatus()).isEqualTo(Settlement.Status.PARTIALLY_PAID);
    assertThat(returned.getOrgNetAmount()).isEqualTo(500_000L);
    assertThat(state.outboxMessages).isEmpty();
  }

  @Test
  void tryCalculateIfEligibleEnforcesSessionsAndPendingChecksAndBusinessDays() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));

    catalogEventPort.sessions =
        List.of(
            new CatalogEventPort.CatalogSessionInfo(
                SESSION_1,
                1,
                "PUBLISHED",
                FIXED_NOW.minusSeconds(7200),
                FIXED_NOW.plusSeconds(3600),
                null,
                null));
    assertThat(service.tryCalculateIfEligible(EVENT_ID)).isEmpty();

    catalogEventPort.sessions =
        List.of(
            new CatalogEventPort.CatalogSessionInfo(
                SESSION_1,
                1,
                "PUBLISHED",
                FIXED_NOW.minusSeconds(7200),
                FIXED_NOW.minusSeconds(3600),
                null,
                null));
    bookingEligibilityPort.result =
        new BookingSettlementEligibilityPort.EligibilityResult(false, true, false, 1, 0);
    assertThat(service.tryCalculateIfEligible(EVENT_ID)).isEmpty();

    bookingEligibilityPort.result =
        new BookingSettlementEligibilityPort.EligibilityResult(true, false, false, 0, 0);
    catalogRefundCheckPort.status = new CatalogRefundCheckPort.PendingRefundStatus(true, 1);
    assertThat(service.tryCalculateIfEligible(EVENT_ID)).isEmpty();

    catalogRefundCheckPort.status = new CatalogRefundCheckPort.PendingRefundStatus(false, 0);
    Settlement calculated = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();
    assertThat(calculated.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-18T09:00:00Z"));

    state.settlements.clear();
    catalogEventPort.sessions =
        List.of(
            new CatalogEventPort.CatalogSessionInfo(
                SESSION_1, 1, "CANCELLED", null, null, null, null));
    Settlement cancelledEvent = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();
    assertThat(cancelledEvent.getPayoutDueAt()).isNull();
  }

  @Test
  void tryCalculateIfEligibleSetsPayoutDeadlineFifteenBusinessDaysAfterSessionEnd() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15);
    catalogEventPort.sessions = List.of(endedSession(FRIDAY_SESSION_END));

    Settlement settlement = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(settlement.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-18T10:00:00Z"));
    assertThat(ictDayOfWeek(settlement.getPayoutDueAt())).isEqualTo(DayOfWeek.FRIDAY);
  }

  @Test
  void tryCalculateIfEligibleUsesStoredPayoutDeadlineInsteadOfFifteenDays() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 10);
    catalogEventPort.sessions = List.of(endedSession(FRIDAY_SESSION_END));

    Settlement settlement = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(settlement.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-11T10:00:00Z"));
    assertThat(ictDayOfWeek(settlement.getPayoutDueAt())).isEqualTo(DayOfWeek.FRIDAY);
  }

  @Test
  void tryCalculateIfEligibleCountsBusinessDaysInVietnamTimeNotUtc() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15);
    catalogEventPort.sessions = List.of(endedSession(Instant.parse("2026-11-27T20:00:00Z")));

    Settlement settlement = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(settlement.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-17T20:00:00Z"));
    assertThat(ictDayOfWeek(settlement.getPayoutDueAt())).isEqualTo(DayOfWeek.FRIDAY);
  }

  @Test
  void recalculationKeepsStoredPayoutDeadlineWhenParameterChanges() {
    Instant storedPayoutDueAt = Instant.parse("2026-12-18T10:00:00Z");
    state.settlements.add(
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .orgNetAmount(0L)
            .payoutDueAt(storedPayoutDueAt)
            .calculatedAt(FIXED_NOW.minusSeconds(86400))
            .build());
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    catalogEventPort.sessions = List.of(endedSession(FRIDAY_SESSION_END));
    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 10);

    Settlement recalculated = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(recalculated.getPayoutDueAt()).isEqualTo(storedPayoutDueAt);
  }

  @Test
  void recalculationFillsMissingPayoutDeadlineOnceAndNeverOverwritesIt() {
    state.settlements.add(
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .orgNetAmount(0L)
            .payoutDueAt(null)
            .calculatedAt(FIXED_NOW.minusSeconds(86400))
            .build());
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    catalogEventPort.sessions = List.of(endedSession(FRIDAY_SESSION_END));
    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 15);

    Settlement filled = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();
    assertThat(filled.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-18T10:00:00Z"));

    state.setParameter(SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS, 10);
    Settlement kept = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(kept.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-18T10:00:00Z"));
  }

  @Test
  void tryCalculateIfEligibleStoresMilestoneDFromLastSessionNotCancelled() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));
    catalogEventPort.sessions =
        List.of(
            endedSession(FRIDAY_SESSION_END),
            new CatalogEventPort.CatalogSessionInfo(
                SESSION_2,
                2,
                "CANCELLED",
                FIXED_NOW.minusSeconds(3600),
                FIXED_NOW.minusSeconds(60),
                null,
                null));

    Settlement settlement = service.tryCalculateIfEligible(EVENT_ID).orElseThrow();

    assertThat(settlement.getLastSessionEndsAt()).isEqualTo(FRIDAY_SESSION_END);
    assertThat(settlement.getPayoutDueAt()).isEqualTo(Instant.parse("2026-12-18T10:00:00Z"));
  }

  @Test
  void calculateWithoutSessionScheduleKeepsStoredMilestoneD() {
    state.settlements.add(
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .settlementNumber("STL-202611-0001")
            .status(Settlement.Status.CALCULATED)
            .lastSessionEndsAt(FRIDAY_SESSION_END)
            .payoutDueAt(Instant.parse("2026-12-18T10:00:00Z"))
            .build());
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 500_000L, 0L, 0L, 500_000L, 0L, 25_000L, 10_000L));

    Settlement recalculated = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    assertThat(recalculated.getLastSessionEndsAt()).isEqualTo(FRIDAY_SESSION_END);
  }

  @Test
  void backfillFillsMissingMilestoneDFromCatalogOnly() {
    Settlement missing =
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .payoutDueAt(Instant.parse("2026-12-18T10:00:00Z"))
            .build();
    Settlement cancelledEvent =
        Settlement.builder()
            .id(UUID.randomUUID())
            .eventId(UUID.randomUUID())
            .orgId(ORG_ID)
            .status(Settlement.Status.CALCULATED)
            .build();
    state.settlements.add(missing);
    state.settlements.add(cancelledEvent);
    catalogEventPort.sessions = List.of(endedSession(FRIDAY_SESSION_END));

    assertThat(service.backfillLastSessionEnds()).isEqualTo(1);
    assertThat(missing.getLastSessionEndsAt()).isEqualTo(FRIDAY_SESSION_END);
    assertThat(cancelledEvent.getLastSessionEndsAt()).isNull();
    assertThat(service.backfillLastSessionEnds()).isZero();
  }

  @Test
  void ticketSalesAreSplitByTicketClassWhenSalesReadModelAddsUp() {
    UUID numbered = UUID.randomUUID();
    UUID general = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 3_600_000L, 0L, 0L, 3_600_000L, 0L, 176_040L, 72_000L));
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 7_200_000L, 0L, 0L, 7_200_000L, 0L, 352_080L, 144_000L));
    state.salesDaily.add(salesDaily(numbered, "Ve phieu du", 2, 0, 3_600_000L, 0));
    state.salesDaily.add(salesDaily(numbered, "Ve phieu du", 4, 0, 7_200_000L, 1));
    state.salesDaily.add(salesDaily(general, "Ve pho thong", 1, 1, 1_000_000L, 1));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    List<SettlementLine> ticketSales =
        state.lines.stream()
            .filter(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE)
            .toList();
    assertThat(ticketSales).hasSize(1);
    SettlementLine line = ticketSales.get(0);
    assertThat(line.getTicketClassId()).isEqualTo(numbered);
    assertThat(line.getTicketClassName()).isEqualTo("Ve phieu du");
    assertThat(line.getQuantity()).isEqualTo(6);
    assertThat(line.getUnitPrice()).isEqualTo(1_800_000L);
    assertThat(line.getAmount()).isEqualTo(10_800_000L);
    assertThat(line.getSessionId()).isEqualTo(SESSION_1);
    assertLinesMatchBalance(settlement);
  }

  @Test
  void ticketSalesStayPerSessionWhenSalesReadModelDoesNotAddUp() {
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(),
            SESSION_1,
            1_000_000L,
            100_000L,
            0L,
            900_000L,
            0L,
            50_000L,
            18_000L));
    state.salesDaily.add(salesDaily(UUID.randomUUID(), "Ve thuong", 1, 0, 900_000L, 0));

    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();

    List<SettlementLine> ticketSales =
        state.lines.stream()
            .filter(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE)
            .toList();
    assertThat(ticketSales).hasSize(1);
    assertThat(ticketSales.get(0).getTicketClassId()).isNull();
    assertThat(ticketSales.get(0).getAmount()).isEqualTo(1_000_000L);
    assertLinesMatchBalance(settlement);
  }

  @Test
  void backfillSplitsTicketSalesOfOpenSettlementWithoutRecalculating() {
    UUID numbered = UUID.randomUUID();
    state.facts.add(
        orderPaidFact(
            UUID.randomUUID(), SESSION_1, 3_600_000L, 0L, 0L, 3_600_000L, 0L, 176_040L, 72_000L));
    Settlement settlement = service.calculateForEvent(EVENT_ID, null).orElseThrow();
    Instant calculatedAt = settlement.getCalculatedAt();
    int outboxBefore = state.outboxMessages.size();
    assertThat(state.lines)
        .filteredOn(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE)
        .extracting(SettlementLine::getTicketClassId)
        .containsExactly((UUID) null);

    state.salesDaily.add(salesDaily(numbered, "Ve phieu du", 2, 0, 3_600_000L, 0));

    assertThat(service.backfillTicketClassLines()).isEqualTo(1);
    assertThat(state.lines)
        .filteredOn(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE)
        .extracting(SettlementLine::getTicketClassId, SettlementLine::getQuantity)
        .containsExactly(org.assertj.core.groups.Tuple.tuple(numbered, 2));
    assertThat(settlement.getCalculatedAt()).isEqualTo(calculatedAt);
    assertThat(state.outboxMessages).hasSize(outboxBefore);
    assertLinesMatchBalance(settlement);
    assertThat(service.backfillTicketClassLines()).isZero();
  }

  private static EventSalesDaily salesDaily(
      UUID ticketClassId, String name, int sold, int refunded, long gross, int dayOffset) {
    return EventSalesDaily.builder()
        .id(
            new EventSalesDaily.Id(
                EVENT_ID, ticketClassId, LocalDate.of(2026, 11, 20).plusDays(dayOffset)))
        .ticketClassName(name)
        .ticketsSold(sold)
        .ticketsRefunded(refunded)
        .grossAmount(gross)
        .currency("VND")
        .build();
  }

  private static CatalogEventPort.CatalogSessionInfo endedSession(Instant endsAt) {
    return new CatalogEventPort.CatalogSessionInfo(
        SESSION_1, 1, "PUBLISHED", endsAt.minusSeconds(7200), endsAt, null, null);
  }

  private static DayOfWeek ictDayOfWeek(Instant instant) {
    return LocalDateTime.ofInstant(instant, ZoneOffset.ofHours(7)).getDayOfWeek();
  }

  private void assertLinesMatchBalance(Settlement settlement) {
    long lineSum =
        state.lines.stream()
            .filter(line -> line.getSettlementId().equals(settlement.getId()))
            .mapToLong(SettlementLine::getAmount)
            .sum();
    long balance =
        settlement.getOrganizerReceivableAmount() - settlement.getOrganizerLiabilityAmount();
    assertThat(lineSum).isEqualTo(balance);
  }

  private static SettlementFinancialFact orderPaidFact(
      UUID orderId,
      UUID sessionId,
      long gross,
      long orgDiscount,
      long platDiscount,
      long payable,
      long platSubsidy,
      long platFee,
      long gwPayFee) {
    return SettlementFinancialFact.builder()
        .id(UUID.randomUUID())
        .sourceEventId(UUID.randomUUID())
        .factType(SettlementFinancialFact.Type.ORDER_PAID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionId(sessionId)
        .sessionName("Session")
        .sessionStartAt(FIXED_NOW.minusSeconds(10800))
        .orderId(orderId)
        .grossAmount(gross)
        .organizerDiscountAmount(orgDiscount)
        .platformDiscountAmount(platDiscount)
        .payableAmount(payable)
        .platformSubsidyAmount(platSubsidy)
        .platformFeeAmount(platFee)
        .gatewayPaymentFeeAmount(gwPayFee)
        .refundedAmount(0L)
        .retainedAmount(0L)
        .gatewayRefundFeeAmount(0L)
        .organizerLiabilityAmount(0L)
        .feeConfigVersion("v1")
        .currency("VND")
        .occurredAt(FIXED_NOW.minusSeconds(10000))
        .build();
  }

  private static SettlementFinancialFact orderCancelledFact(
      UUID orderId,
      UUID sessionId,
      long gross,
      long refunded,
      long retained,
      long platFee,
      long gwPayFee,
      long gwRefundFee) {
    return SettlementFinancialFact.builder()
        .id(UUID.randomUUID())
        .sourceEventId(UUID.randomUUID())
        .factType(SettlementFinancialFact.Type.ORDER_CANCELLED)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionId(sessionId)
        .sessionName("Session")
        .sessionStartAt(FIXED_NOW.minusSeconds(10800))
        .orderId(orderId)
        .grossAmount(gross)
        .organizerDiscountAmount(0L)
        .platformDiscountAmount(0L)
        .payableAmount(gross)
        .platformSubsidyAmount(0L)
        .platformFeeAmount(platFee)
        .gatewayPaymentFeeAmount(gwPayFee)
        .refundedAmount(refunded)
        .retainedAmount(retained)
        .gatewayRefundFeeAmount(gwRefundFee)
        .organizerLiabilityAmount(Math.max(platFee + gwPayFee + gwRefundFee - retained, 0L))
        .feeConfigVersion("v1")
        .currency("VND")
        .occurredAt(FIXED_NOW.minusSeconds(5000))
        .build();
  }

  private static SettlementFinancialFact organizerRefundFact(
      UUID orderId,
      UUID sessionId,
      long gross,
      long refunded,
      long gwPayFee,
      long gwRefundFeeTotal) {
    return SettlementFinancialFact.builder()
        .id(UUID.randomUUID())
        .sourceEventId(UUID.randomUUID())
        .factType(SettlementFinancialFact.Type.ORGANIZER_REFUND_COMPLETED)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionId(sessionId)
        .sessionName("Session")
        .sessionStartAt(FIXED_NOW.minusSeconds(10800))
        .orderId(orderId)
        .grossAmount(gross)
        .organizerDiscountAmount(0L)
        .platformDiscountAmount(0L)
        .payableAmount(gross)
        .platformSubsidyAmount(0L)
        .platformFeeAmount(0L)
        .gatewayPaymentFeeAmount(gwPayFee)
        .refundedAmount(refunded)
        .retainedAmount(0L)
        .gatewayRefundFeeAmount(gwRefundFeeTotal)
        .organizerLiabilityAmount(gwPayFee + gwRefundFeeTotal)
        .feeConfigVersion("v1")
        .currency("VND")
        .occurredAt(FIXED_NOW.minusSeconds(2000))
        .build();
  }

  private static TransactionTemplate immediateTransactionTemplate(List<String> callOrder) {
    return new TransactionTemplate(
        new PlatformTransactionManager() {
          @Override
          public TransactionStatus getTransaction(TransactionDefinition definition) {
            callOrder.add("txBegin");
            return new SimpleTransactionStatus();
          }

          @Override
          public void commit(TransactionStatus status) {}

          @Override
          public void rollback(TransactionStatus status) {}
        });
  }

  private static final class FakeCatalogEventPort implements CatalogEventPort {
    private final List<String> callOrder;
    private List<CatalogSessionInfo> sessions = List.of();
    private String nameVi = "Su kien";
    private String nameEn = "Event";
    private boolean namesAvailable = true;
    private int listEventsCalls;

    private FakeCatalogEventPort(List<String> callOrder) {
      this.callOrder = callOrder;
    }

    @Override
    public CatalogEventSessions getEventSessions(UUID eventId) {
      return new CatalogEventSessions(eventId, ORG_ID, sessions);
    }

    @Override
    public Map<UUID, CatalogEventSummary> listEventsByIds(Collection<UUID> eventIds) {
      callOrder.add("catalogNames");
      listEventsCalls++;
      if (!namesAvailable) {
        return Map.of();
      }
      Map<UUID, CatalogEventSummary> summaries = new HashMap<>();
      for (UUID eventId : eventIds) {
        summaries.put(
            eventId, new CatalogEventSummary(eventId, ORG_ID, nameVi, nameEn, "slug", "APPROVED"));
      }
      return summaries;
    }
  }

  private static final class FakeOrganizationDirectoryPort implements OrganizationDirectoryPort {
    private final List<String> callOrder;
    private String displayName = "Organizer";
    private boolean available = true;
    private int findDisplayNameCalls;

    private FakeOrganizationDirectoryPort(List<String> callOrder) {
      this.callOrder = callOrder;
    }

    @Override
    public Map<UUID, String> findDisplayNames(Collection<UUID> organizationIds) {
      callOrder.add("identityNames");
      findDisplayNameCalls++;
      if (!available) {
        return Map.of();
      }
      Map<UUID, String> names = new HashMap<>();
      for (UUID organizationId : organizationIds) {
        names.put(organizationId, displayName);
      }
      return names;
    }
  }

  private static final class FakeBookingEligibilityPort
      implements BookingSettlementEligibilityPort {
    private EligibilityResult result = new EligibilityResult(true, false, false, 0, 0);

    @Override
    public EligibilityResult checkEventSettlementEligibility(UUID eventId) {
      return result;
    }
  }

  private static final class FakeCatalogRefundCheckPort implements CatalogRefundCheckPort {
    private PendingRefundStatus status = new PendingRefundStatus(false, 0);

    @Override
    public PendingRefundStatus checkPendingRefundRequests(UUID eventId) {
      return status;
    }
  }

  private static final class InMemoryState {
    private final List<String> callOrder = new ArrayList<>();
    private final List<Settlement> settlements = new ArrayList<>();
    private long settlementSequence;
    private final List<SettlementFinancialFact> facts = new ArrayList<>();
    private final List<SettlementLine> lines = new ArrayList<>();
    private final List<EventSalesDaily> salesDaily = new ArrayList<>();
    private final List<SettlementHold> holds = new ArrayList<>();
    private final List<SettlementApprovalRevocation> revocations = new ArrayList<>();
    private final List<OrganizerDebt> debts = new ArrayList<>();
    private final List<OrganizerDebtPayment> debtPayments = new ArrayList<>();
    private final List<SystemParameter> parameters = new ArrayList<>();
    private final List<OutboxMessage> outboxMessages = new ArrayList<>();
    private long payoutAmount;
    private final OutboxWriter outboxWriter =
        message -> {
          outboxMessages.add(message);
          return UUID.randomUUID();
        };

    private void setParameter(String key, int value) {
      parameters.removeIf(row -> row.getParameterKey().equals(key));
      parameters.add(
          SystemParameter.builder()
              .id(UUID.randomUUID())
              .parameterGroup("settlement")
              .parameterKey(key)
              .value(value)
              .updatedAt(FIXED_NOW)
              .build());
    }

    private SettlementRepository settlementProxy() {
      return (SettlementRepository)
          Proxy.newProxyInstance(
              SettlementRepository.class.getClassLoader(),
              new Class<?>[] {SettlementRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "findByEventId" -> {
                      callOrder.add("read");
                      yield settlements.stream()
                          .filter(s -> s.getEventId().equals(args[0]))
                          .findFirst();
                    }
                    case "findByEventIdForUpdate" -> {
                      callOrder.add("rowLock");
                      yield settlements.stream()
                          .filter(s -> s.getEventId().equals(args[0]))
                          .findFirst();
                    }
                    case "nextSettlementNumber" -> ++settlementSequence;
                    case "findByLastSessionEndsAtIsNullAndPayoutDueAtIsNotNull" ->
                        settlements.stream()
                            .filter(
                                s -> s.getLastSessionEndsAt() == null && s.getPayoutDueAt() != null)
                            .toList();
                    case "findWithTicketSalesNotSplitByClass" -> {
                      @SuppressWarnings("unchecked")
                      Collection<Settlement.Status> statuses =
                          (Collection<Settlement.Status>) args[0];
                      yield settlements.stream()
                          .filter(s -> statuses.contains(s.getStatus()))
                          .filter(
                              s ->
                                  lines.stream()
                                      .anyMatch(
                                          l ->
                                              l.getSettlementId().equals(s.getId())
                                                  && l.getItemType()
                                                      == SettlementLine.Type.TICKET_SALE
                                                  && l.getTicketClassId() == null))
                          .toList();
                    }
                    case "fillLastSessionEndsAt" -> {
                      int updated = 0;
                      for (Settlement s : settlements) {
                        if (s.getId().equals(args[0]) && s.getLastSessionEndsAt() == null) {
                          s.setLastSessionEndsAt((Instant) args[1]);
                          updated++;
                        }
                      }
                      yield updated;
                    }
                    case "save", "saveAndFlush" -> {
                      Settlement settlement = (Settlement) args[0];
                      if (settlement.getId() == null) {
                        settlement.setId(UUID.randomUUID());
                      }
                      settlements.removeIf(s -> s.getId().equals(settlement.getId()));
                      settlements.add(settlement);
                      yield settlement;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private SettlementFinancialFactRepository factProxy() {
      return (SettlementFinancialFactRepository)
          Proxy.newProxyInstance(
              SettlementFinancialFactRepository.class.getClassLoader(),
              new Class<?>[] {SettlementFinancialFactRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "findByEventId" ->
                        facts.stream().filter(f -> f.getEventId().equals(args[0])).toList();
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private SettlementLineRepository lineProxy() {
      return (SettlementLineRepository)
          Proxy.newProxyInstance(
              SettlementLineRepository.class.getClassLoader(),
              new Class<?>[] {SettlementLineRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "deleteBySettlementId" -> {
                      lines.removeIf(l -> l.getSettlementId().equals(args[0]));
                      yield null;
                    }
                    case "findBySettlementId" ->
                        lines.stream().filter(l -> l.getSettlementId().equals(args[0])).toList();
                    case "deleteAll" -> {
                      @SuppressWarnings("unchecked")
                      Iterable<SettlementLine> removed = (Iterable<SettlementLine>) args[0];
                      List<SettlementLine> copy = new ArrayList<>();
                      removed.forEach(copy::add);
                      lines.removeAll(copy);
                      yield null;
                    }
                    case "flush" -> null;
                    case "saveAll" -> {
                      @SuppressWarnings("unchecked")
                      Iterable<SettlementLine> batch = (Iterable<SettlementLine>) args[0];
                      List<SettlementLine> saved = new ArrayList<>();
                      for (SettlementLine line : batch) {
                        if (line.getId() == null) {
                          line.setId(UUID.randomUUID());
                        }
                        lines.add(line);
                        saved.add(line);
                      }
                      yield saved;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private SettlementHoldRepository holdProxy() {
      return (SettlementHoldRepository)
          Proxy.newProxyInstance(
              SettlementHoldRepository.class.getClassLoader(),
              new Class<?>[] {SettlementHoldRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "existsBySettlementIdAndStatus" ->
                        holds.stream()
                            .anyMatch(
                                h ->
                                    h.getSettlementId().equals(args[0])
                                        && h.getStatus() == args[1]);
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private SettlementPayoutRepository payoutProxy() {
      return (SettlementPayoutRepository)
          Proxy.newProxyInstance(
              SettlementPayoutRepository.class.getClassLoader(),
              new Class<?>[] {SettlementPayoutRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "sumAmountBySettlementId" -> payoutAmount;
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private SettlementApprovalRevocationRepository revocationProxy() {
      return (SettlementApprovalRevocationRepository)
          Proxy.newProxyInstance(
              SettlementApprovalRevocationRepository.class.getClassLoader(),
              new Class<?>[] {SettlementApprovalRevocationRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "save" -> {
                      SettlementApprovalRevocation rev = (SettlementApprovalRevocation) args[0];
                      if (rev.getId() == null) {
                        rev.setId(UUID.randomUUID());
                      }
                      revocations.add(rev);
                      yield rev;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private OrganizerDebtRepository debtProxy() {
      return (OrganizerDebtRepository)
          Proxy.newProxyInstance(
              OrganizerDebtRepository.class.getClassLoader(),
              new Class<?>[] {OrganizerDebtRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "findBySettlementId", "findBySettlementIdForUpdate" ->
                        debts.stream().filter(d -> d.getSettlementId().equals(args[0])).findFirst();
                    case "save" -> {
                      OrganizerDebt debt = (OrganizerDebt) args[0];
                      if (debt.getId() == null) {
                        debt.setId(UUID.randomUUID());
                      }
                      debts.removeIf(d -> d.getId().equals(debt.getId()));
                      debts.add(debt);
                      yield debt;
                    }
                    case "delete" -> {
                      OrganizerDebt debt = (OrganizerDebt) args[0];
                      debts.removeIf(d -> d.getId().equals(debt.getId()));
                      yield null;
                    }
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }

    private OrganizerDebtPaymentRepository debtPaymentProxy() {
      return (OrganizerDebtPaymentRepository)
          Proxy.newProxyInstance(
              OrganizerDebtPaymentRepository.class.getClassLoader(),
              new Class<?>[] {OrganizerDebtPaymentRepository.class},
              (proxy, method, args) ->
                  switch (method.getName()) {
                    case "existsByDebtIdAndStatus" ->
                        debtPayments.stream()
                            .anyMatch(
                                p -> p.getDebtId().equals(args[0]) && p.getStatus() == args[1]);
                    case "findByDebtId" ->
                        debtPayments.stream().filter(p -> p.getDebtId().equals(args[0])).toList();
                    default -> throw new UnsupportedOperationException(method.getName());
                  });
    }
  }
}
