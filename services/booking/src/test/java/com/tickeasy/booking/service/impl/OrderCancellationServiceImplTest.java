package com.tickeasy.booking.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.grpc.TicketOrderAdapter;
import com.tickeasy.booking.model.dto.cancellation.CancellationQuoteResponse;
import com.tickeasy.booking.model.dto.cancellation.CreateCancellationResult;
import com.tickeasy.booking.model.dto.cancellation.CreateOrderCancellationRequest;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.PaymentRefundPort;
import com.tickeasy.booking.service.PaymentRefundSummaryPort;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

class OrderCancellationServiceImplTest {

  private static final UUID BUYER_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OTHER_BUYER_ID =
      UUID.fromString("99999999-9999-4999-8999-999999999999");
  private static final UUID ORDER_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID EVENT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ORG_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID SESSION_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID PAYMENT_TX_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final Instant NOW = Instant.parse("2026-12-01T10:00:00Z");
  private static final Instant SESSION_START = Instant.parse("2026-12-10T10:00:00Z");

  private OrderRepository orderRepository;
  private OrderItemRepository orderItemRepository;
  private OrderCancellationRepository orderCancellationRepository;
  private RefundBatchItemRepository refundBatchItemRepository;
  private TicketOrderAdapter ticketOrderAdapter;
  private OrderEventProducer orderEventProducer;
  private PaymentRefundPort paymentRefundPort;
  private PaymentRefundSummaryPort paymentRefundSummaryPort;
  private OrderCancellationServiceImpl service;

  @BeforeEach
  void setUp() {
    orderRepository = mock(OrderRepository.class);
    orderItemRepository = mock(OrderItemRepository.class);
    orderCancellationRepository = mock(OrderCancellationRepository.class);
    refundBatchItemRepository = mock(RefundBatchItemRepository.class);
    VoucherRepository voucherRepository = mock(VoucherRepository.class);
    ticketOrderAdapter = mock(TicketOrderAdapter.class);
    orderEventProducer = mock(OrderEventProducer.class);
    paymentRefundPort = mock(PaymentRefundPort.class);
    paymentRefundSummaryPort = mock(PaymentRefundSummaryPort.class);

    PlatformTransactionManager txManager =
        new PlatformTransactionManager() {
          @Override
          public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
          }

          @Override
          public void commit(TransactionStatus status) {}

          @Override
          public void rollback(TransactionStatus status) {}
        };

    service =
        new OrderCancellationServiceImpl(
            orderRepository,
            orderItemRepository,
            orderCancellationRepository,
            refundBatchItemRepository,
            voucherRepository,
            ticketOrderAdapter,
            orderEventProducer,
            paymentRefundPort,
            paymentRefundSummaryPort,
            new RefundProperties(),
            Clock.fixed(NOW, ZoneOffset.UTC),
            txManager);
  }

  @Test
  void getQuoteDeniesOtherBuyerWithNotFoundAndBlocksCheckedInTicket() {
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, OTHER_BUYER_ID))
        .thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.getQuote(OTHER_BUYER_ID, ORDER_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_ORDER_NOT_FOUND);

    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    OrderItem item = orderItem(order.getId());
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, BUYER_ID))
        .thenReturn(Optional.of(order));
    when(orderItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of(item));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(ticketOrderAdapter.listTicketsByOrder(ORDER_ID))
        .thenReturn(
            List.of(
                new TicketOrderAdapter.IssuedTicket(
                    UUID.randomUUID(), item.getId(), "CHECKED_IN")));

    CancellationQuoteResponse quote = service.getQuote(BUYER_ID, ORDER_ID);
    assertThat(quote.isCancellable()).isFalse();
    assertThat(quote.blockedReason()).isEqualTo("TICKET_CHECKED_IN");
  }

  @Test
  void createCancellationReplaysSameKeyAndRejectsDifferentKeyWith409() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    OrderCancellation existing =
        OrderCancellation.builder()
            .id(UUID.randomUUID())
            .orderId(ORDER_ID)
            .requestedBy(BUYER_ID)
            .status(OrderCancellation.Status.PROCESSING)
            .refundRateBp(7000)
            .refundBaseAmount(1_000_000L)
            .refundAmount(700_000L)
            .retainedAmount(300_000L)
            .idempotencyKey("key-1")
            .requestedAt(NOW)
            .updatedAt(NOW)
            .build();

    when(orderCancellationRepository.findByIdempotencyKey("key-1"))
        .thenReturn(Optional.of(existing));
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, BUYER_ID))
        .thenReturn(Optional.of(order));

    CreateCancellationResult replay =
        service.createCancellation(
            BUYER_ID, ORDER_ID, "key-1", new CreateOrderCancellationRequest("change"));
    assertThat(replay.completedImmediately()).isFalse();
    assertThat(replay.cancellation().id()).isEqualTo(existing.getId());

    when(orderCancellationRepository.findByIdempotencyKey("key-2")).thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.of(existing));

    assertThatThrownBy(
            () ->
                service.createCancellation(
                    BUYER_ID, ORDER_ID, "key-2", new CreateOrderCancellationRequest("change")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_CANCELLATION_EXISTS);
  }

  @Test
  void createCancellationRejectsWhenTicketingReportsCheckedInAndKeepsOrderPaid() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    UUID cancellationId = UUID.randomUUID();

    when(orderCancellationRepository.findByIdempotencyKey("key-checked"))
        .thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(orderCancellationRepository.saveAndFlush(any(OrderCancellation.class)))
        .thenAnswer(
            inv -> {
              OrderCancellation c = inv.getArgument(0);
              c.setId(cancellationId);
              return c;
            });
    when(orderCancellationRepository.findByIdForUpdate(cancellationId))
        .thenAnswer(
            inv ->
                Optional.of(
                    OrderCancellation.builder()
                        .id(cancellationId)
                        .orderId(ORDER_ID)
                        .requestedBy(BUYER_ID)
                        .status(OrderCancellation.Status.PENDING)
                        .refundRateBp(7000)
                        .refundBaseAmount(1_000_000L)
                        .refundAmount(700_000L)
                        .retainedAmount(300_000L)
                        .idempotencyKey("key-checked")
                        .requestedAt(NOW)
                        .build()));
    when(ticketOrderAdapter.prepareOrderCancellation(ORDER_ID, cancellationId))
        .thenReturn(
            new TicketOrderAdapter.PrepareCancellationResult(
                false, "TICKET_ALREADY_CHECKED_IN", 0));

    assertThatThrownBy(
            () ->
                service.createCancellation(
                    BUYER_ID, ORDER_ID, "key-checked", new CreateOrderCancellationRequest(null)))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex -> {
              BusinessException be = (BusinessException) ex;
              assertThat(be.getErrorCode()).isEqualTo(ErrorCode.BOOKING_CANCELLATION_REJECTED);
              assertThat(be.getDetails()).hasSize(1);
              assertThat(be.getDetails().get(0))
                  .containsEntry("blocked_reason", "TICKET_CHECKED_IN");
            });
    assertThat(order.getStatus()).isEqualTo(Order.Status.PAID);
    verify(paymentRefundPort, never()).requestRefund(any(), any(), any());
  }

  @Test
  void createCancellationWithZeroPercentRefundCompletesImmediatelyWithoutCallingPayment() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), NOW.plusSeconds(12L * 3600L));
    OrderItem item = orderItem(order.getId());
    UUID cancellationId = UUID.randomUUID();
    OrderCancellation[] holder = new OrderCancellation[1];

    when(orderCancellationRepository.findByIdempotencyKey("key-zero")).thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(orderCancellationRepository.saveAndFlush(any(OrderCancellation.class)))
        .thenAnswer(
            inv -> {
              OrderCancellation c = inv.getArgument(0);
              c.setId(cancellationId);
              holder[0] = c;
              return c;
            });
    when(orderCancellationRepository.findByIdForUpdate(cancellationId))
        .thenAnswer(inv -> Optional.of(holder[0]));
    when(orderItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of(item));
    when(ticketOrderAdapter.prepareOrderCancellation(ORDER_ID, cancellationId))
        .thenReturn(new TicketOrderAdapter.PrepareCancellationResult(true, "", 1));

    CreateCancellationResult result =
        service.createCancellation(BUYER_ID, ORDER_ID, "key-zero", null);

    assertThat(result.completedImmediately()).isTrue();
    assertThat(result.cancellation().status()).isEqualTo(OrderCancellation.Status.COMPLETED);
    assertThat(result.cancellation().orderStatus()).isEqualTo(Order.Status.CANCELLED);
    assertThat(result.cancellation().refundStatus()).isEqualTo(Order.RefundStatus.NONE);
    assertThat(result.cancellation().refundAmount()).isZero();
    verify(paymentRefundPort, never()).requestRefund(any(), any(), any());

    ArgumentCaptor<OrderCancelledPayload> captor =
        ArgumentCaptor.forClass(OrderCancelledPayload.class);
    verify(orderEventProducer).publishCancelled(captor.capture(), any(), any());
    assertThat(captor.getValue().wasPaid()).isTrue();
    assertThat(captor.getValue().refundStatus()).isEqualTo("NONE");
    assertThat(captor.getValue().retainedAmount()).isEqualTo(1_000_000L);
  }

  @Test
  void createCancellationWithPositiveRefundRequestsPaymentAndEnforcesCap() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    UUID cancellationId = UUID.randomUUID();
    OrderCancellation[] holder = new OrderCancellation[1];

    when(orderCancellationRepository.findByIdempotencyKey("key-pos")).thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(orderCancellationRepository.saveAndFlush(any(OrderCancellation.class)))
        .thenAnswer(
            inv -> {
              OrderCancellation c = inv.getArgument(0);
              c.setId(cancellationId);
              holder[0] = c;
              return c;
            });
    when(orderCancellationRepository.findByIdForUpdate(cancellationId))
        .thenAnswer(inv -> Optional.of(holder[0]));
    when(ticketOrderAdapter.prepareOrderCancellation(ORDER_ID, cancellationId))
        .thenReturn(new TicketOrderAdapter.PrepareCancellationResult(true, "", 1));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, null, cancellationId))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(0L, 0L, List.of(), 0L));

    CreateCancellationResult result =
        service.createCancellation(BUYER_ID, ORDER_ID, "key-pos", null);

    assertThat(result.completedImmediately()).isFalse();
    assertThat(result.cancellation().status()).isEqualTo(OrderCancellation.Status.PROCESSING);
    assertThat(result.cancellation().orderStatus()).isEqualTo(Order.Status.CANCELLATION_PENDING);
    assertThat(result.cancellation().refundStatus()).isEqualTo(Order.RefundStatus.PENDING);

    ArgumentCaptor<OrderRefundRequestedPayload> captor =
        ArgumentCaptor.forClass(OrderRefundRequestedPayload.class);
    verify(paymentRefundPort).requestRefund(captor.capture(), any(), any());
    assertThat(captor.getValue().refundAmount()).isEqualTo(700_000L);
    assertThat(captor.getValue().sourceType()).isEqualTo("BUYER_CANCELLATION");
  }

  @Test
  void createCancellationRejectsWhenCumulativeRefundExceedsPayableAmount() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    UUID cancellationId = UUID.randomUUID();
    OrderCancellation[] holder = new OrderCancellation[1];

    when(orderCancellationRepository.findByIdempotencyKey("key-cap")).thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(orderCancellationRepository.saveAndFlush(any(OrderCancellation.class)))
        .thenAnswer(
            inv -> {
              OrderCancellation c = inv.getArgument(0);
              c.setId(cancellationId);
              holder[0] = c;
              return c;
            });
    when(orderCancellationRepository.findByIdForUpdate(cancellationId))
        .thenAnswer(inv -> Optional.of(holder[0]));
    when(ticketOrderAdapter.prepareOrderCancellation(ORDER_ID, cancellationId))
        .thenReturn(new TicketOrderAdapter.PrepareCancellationResult(true, "", 1));
    when(paymentRefundSummaryPort.getOrderRefundSummary(ORDER_ID, null, cancellationId))
        .thenReturn(new PaymentRefundSummaryPort.OrderRefundSummary(500_000L, 0L, List.of(), 0L));

    assertThatThrownBy(() -> service.createCancellation(BUYER_ID, ORDER_ID, "key-cap", null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_CANCELLATION_REJECTED);

    verify(ticketOrderAdapter).revertOrderCancellation(ORDER_ID, cancellationId);
    verify(paymentRefundPort, never()).requestRefund(any(), any(), any());
  }

  @Test
  void getCancellationEnforcesOwnershipAndNotFound() {
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, OTHER_BUYER_ID))
        .thenReturn(Optional.empty());
    assertThatThrownBy(() -> service.getCancellation(OTHER_BUYER_ID, ORDER_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_ORDER_NOT_FOUND);

    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, BUYER_ID))
        .thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());

    assertThatThrownBy(() -> service.getCancellation(BUYER_ID, ORDER_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_CANCELLATION_NOT_FOUND);
  }

  @Test
  void blocksAlreadyFullyRefundedCompensationOrderInQuoteAndCreate() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), NOW.plusSeconds(12L * 3600L));
    order.setRefundStatus(Order.RefundStatus.FULLY_REFUNDED);

    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, BUYER_ID))
        .thenReturn(Optional.of(order));
    when(orderItemRepository.findByOrderId(ORDER_ID)).thenReturn(List.of(orderItem(ORDER_ID)));
    when(orderCancellationRepository.findByOrderId(ORDER_ID)).thenReturn(Optional.empty());
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(false);
    when(ticketOrderAdapter.listTicketsByOrder(ORDER_ID)).thenReturn(List.of());

    CancellationQuoteResponse quote = service.getQuote(BUYER_ID, ORDER_ID);
    assertThat(quote.isCancellable()).isFalse();
    assertThat(quote.blockedReason())
        .isEqualTo(OrderCancellationServiceImpl.BLOCKED_REFUND_LIMIT_EXCEEDED);

    when(orderCancellationRepository.findByIdempotencyKey("key-comp")).thenReturn(Optional.empty());
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));

    assertThatThrownBy(() -> service.createCancellation(BUYER_ID, ORDER_ID, "key-comp", null))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex -> {
              BusinessException be = (BusinessException) ex;
              assertThat(be.getErrorCode()).isEqualTo(ErrorCode.BOOKING_CANCELLATION_REJECTED);
              assertThat(be.getDetails().get(0))
                  .containsEntry(
                      "blocked_reason", OrderCancellationServiceImpl.BLOCKED_REFUND_LIMIT_EXCEEDED);
            });
    assertThat(order.getRefundStatus()).isEqualTo(Order.RefundStatus.FULLY_REFUNDED);
    assertThat(order.getStatus()).isEqualTo(Order.Status.PAID);
  }

  @Test
  void replayOfPendingCancellationRevertsTicketingLockWhenFinalizationRejects() {
    Order order = paidOrder(1_000_000L, tieredPolicy(24, 7000), SESSION_START);
    UUID cancellationId = UUID.randomUUID();
    OrderCancellation pending =
        OrderCancellation.builder()
            .id(cancellationId)
            .orderId(ORDER_ID)
            .requestedBy(BUYER_ID)
            .status(OrderCancellation.Status.PENDING)
            .refundRateBp(7000)
            .refundBaseAmount(1_000_000L)
            .refundAmount(700_000L)
            .retainedAmount(300_000L)
            .idempotencyKey("key-replay-reject")
            .requestedAt(NOW)
            .build();

    when(orderCancellationRepository.findByIdempotencyKey("key-replay-reject"))
        .thenReturn(Optional.of(pending));
    when(orderRepository.findByIdAndBuyerAccountId(ORDER_ID, BUYER_ID))
        .thenReturn(Optional.of(order));
    when(orderRepository.findByIdForUpdate(ORDER_ID)).thenReturn(Optional.of(order));
    when(orderCancellationRepository.findByIdForUpdate(cancellationId))
        .thenReturn(Optional.of(pending));
    when(ticketOrderAdapter.prepareOrderCancellation(ORDER_ID, cancellationId))
        .thenReturn(new TicketOrderAdapter.PrepareCancellationResult(true, "", 1));
    when(refundBatchItemRepository.existsByOrderIdAndStatusNot(
            ORDER_ID, RefundBatchItem.Status.SUCCEEDED))
        .thenReturn(true);

    assertThatThrownBy(
            () -> service.createCancellation(BUYER_ID, ORDER_ID, "key-replay-reject", null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_CANCELLATION_REJECTED);

    verify(ticketOrderAdapter).revertOrderCancellation(ORDER_ID, cancellationId);
    assertThat(pending.getStatus()).isEqualTo(OrderCancellation.Status.REJECTED);
    assertThat(pending.getFailureCode())
        .isEqualTo(OrderCancellationServiceImpl.BLOCKED_CANCELLATION_IN_PROGRESS);
  }

  @Test
  void validatesMissingAndMalformedIdempotencyKey() {
    assertThatThrownBy(() -> service.createCancellation(BUYER_ID, ORDER_ID, null, null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);

    assertThatThrownBy(() -> service.createCancellation(BUYER_ID, ORDER_ID, "bad key", null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.IDEMPOTENCY_KEY_INVALID);
  }

  private static Order paidOrder(
      long payableAmount, RefundPolicySnapshot policy, Instant sessionStart) {
    return Order.builder()
        .id(ORDER_ID)
        .buyerAccountId(BUYER_ID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .sessionId(SESSION_ID)
        .sessionStartAt(sessionStart)
        .status(Order.Status.PAID)
        .refundStatus(Order.RefundStatus.NONE)
        .subtotalAmount(payableAmount)
        .payableAmount(payableAmount)
        .paymentTransactionId(PAYMENT_TX_ID)
        .gatewayPaymentFeeAmount(20_000L)
        .feeConfigVersion("finance-v1")
        .refundPolicySnapshot(policy)
        .paidAt(NOW.minusSeconds(3600))
        .build();
  }

  private static OrderItem orderItem(UUID orderId) {
    return OrderItem.builder()
        .id(UUID.randomUUID())
        .orderId(orderId)
        .sessionId(SESSION_ID)
        .ticketClassId(UUID.randomUUID())
        .ticketClassName("VIP")
        .seatLabel("A1")
        .quantity(1)
        .listPrice(1_000_000L)
        .salePrice(1_000_000L)
        .paidPrice(1_000_000L)
        .platformFeeRateBp(500)
        .platformFeeAmount(50_000L)
        .status(OrderItem.Status.VALID)
        .build();
  }

  private static RefundPolicySnapshot tieredPolicy(int hours, int rateBp) {
    return RefundPolicySnapshot.builder()
        .type("TIERED")
        .tiers(List.of(new RefundPolicySnapshot.Tier(hours, rateBp)))
        .build();
  }
}
