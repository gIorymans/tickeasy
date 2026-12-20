package com.tickeasy.booking.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.grpc.TicketOrderAdapter;
import com.tickeasy.booking.model.dto.cancellation.CreateCancellationResult;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.RefundBatch;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.booking.repository.EventWaitingRoomRedisRepository;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.RefundBatchRepository;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.impl.LocalBookingRefundSummaryAdapter;
import com.tickeasy.booking.service.impl.OrderCancellationServiceImpl;
import com.tickeasy.booking.service.impl.OutboxPaymentRefundAdapter;
import com.tickeasy.booking.service.impl.RefundBatchServiceImpl;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.JdbcOutboxRepository;
import com.tickeasy.common.outbox.JdbcOutboxWriter;
import com.tickeasy.common.outbox.OutboxWriter;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@ActiveProfiles("test")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class CancellationAndRefundRetryIT {

  @Container @ServiceConnection
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  @Autowired private OrderRepository orderRepository;
  @Autowired private OrderItemRepository orderItemRepository;
  @Autowired private OrderCancellationRepository orderCancellationRepository;
  @Autowired private RefundBatchRepository refundBatchRepository;
  @Autowired private RefundBatchItemRepository refundBatchItemRepository;
  @Autowired private VoucherRepository voucherRepository;
  @Autowired private PlatformTransactionManager transactionManager;
  @Autowired private JdbcTemplate jdbcTemplate;

  @Test
  void zeroPercentCancellationPersistsOrderCancelledOutboxAndRetryIsIdempotent() {
    Instant now = Instant.parse("2026-12-01T12:00:00Z");
    UUID buyerId = UUID.randomUUID();
    UUID eventId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID sessionId = UUID.randomUUID();

    Order order =
        orderRepository.saveAndFlush(
            Order.builder()
                .buyerAccountId(buyerId)
                .eventId(eventId)
                .orgId(orgId)
                .sessionId(sessionId)
                .sessionStartAt(now.plusSeconds(12L * 3600L))
                .status(Order.Status.PAID)
                .refundStatus(Order.RefundStatus.NONE)
                .subtotalAmount(500_000L)
                .payableAmount(500_000L)
                .paymentTransactionId(UUID.randomUUID())
                .gatewayPaymentFeeAmount(10_000L)
                .feeConfigVersion("finance-v1")
                .refundPolicySnapshot(
                    RefundPolicySnapshot.builder()
                        .type("TIERED")
                        .tiers(List.of(new RefundPolicySnapshot.Tier(24, 7000)))
                        .build())
                .paidAt(now.minusSeconds(3600))
                .build());

    orderItemRepository.saveAndFlush(
        OrderItem.builder()
            .orderId(order.getId())
            .sessionId(sessionId)
            .ticketClassId(UUID.randomUUID())
            .ticketClassName("GA")
            .quantity(1)
            .listPrice(500_000L)
            .salePrice(500_000L)
            .paidPrice(500_000L)
            .platformFeeRateBp(500)
            .platformFeeAmount(25_000L)
            .status(OrderItem.Status.VALID)
            .build());

    Clock fixedClock = Clock.fixed(now, ZoneOffset.UTC);
    ObjectMapper objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
    OutboxWriter outboxWriter =
        new JdbcOutboxWriter(
            new JdbcOutboxRepository(jdbcTemplate, "outbox_events"),
            objectMapper,
            "booking-service",
            fixedClock);
    OrderEventProducer producer = new OrderEventProducer(outboxWriter);
    LocalBookingRefundSummaryAdapter summaryAdapter =
        new LocalBookingRefundSummaryAdapter(
            orderCancellationRepository, refundBatchItemRepository);
    OutboxPaymentRefundAdapter refundPort = new OutboxPaymentRefundAdapter(producer);
    TicketOrderAdapter ticketOrderAdapter = mock(TicketOrderAdapter.class);
    when(ticketOrderAdapter.prepareOrderCancellation(eq(order.getId()), any()))
        .thenReturn(new TicketOrderAdapter.PrepareCancellationResult(true, "", 1));

    OrderCancellationServiceImpl cancellationService =
        new OrderCancellationServiceImpl(
            orderRepository,
            orderItemRepository,
            orderCancellationRepository,
            refundBatchItemRepository,
            voucherRepository,
            ticketOrderAdapter,
            producer,
            refundPort,
            summaryAdapter,
            new RefundProperties(),
            fixedClock,
            transactionManager);

    CreateCancellationResult result =
        cancellationService.createCancellation(buyerId, order.getId(), "it-zero-key", null);
    assertThat(result.completedImmediately()).isTrue();
    List<String> outboxEventTypes =
        jdbcTemplate.queryForList(
            "select event_type from outbox_events order by created_at asc", String.class);
    assertThat(outboxEventTypes).containsExactly("ORDER_CANCELLED");

    assertThatThrownBy(
            () ->
                orderCancellationRepository.saveAndFlush(
                    OrderCancellation.builder()
                        .orderId(order.getId())
                        .requestedBy(buyerId)
                        .status(OrderCancellation.Status.PENDING)
                        .refundRateBp(0)
                        .refundBaseAmount(500_000L)
                        .refundAmount(0L)
                        .retainedAmount(500_000L)
                        .idempotencyKey("other-key")
                        .requestedAt(now)
                        .build()))
        .isInstanceOf(DataIntegrityViolationException.class);

    UUID requestId = UUID.randomUUID();
    RefundBatch batch =
        refundBatchRepository.saveAndFlush(
            RefundBatch.builder()
                .refundRequestId(requestId)
                .eventId(eventId)
                .orgId(orgId)
                .sessionIds(new UUID[] {sessionId})
                .reasonType("SESSION_CANCELLED")
                .feeConfigVersion("finance-v1")
                .status(RefundBatch.Status.ACTION_REQUIRED)
                .totalItems(1)
                .totalTargetRefundAmount(500_000L)
                .totalAdditionalRefundAmount(500_000L)
                .currency("VND")
                .build());
    RefundBatchItem item =
        refundBatchItemRepository.saveAndFlush(
            RefundBatchItem.builder()
                .refundBatchId(batch.getId())
                .refundRequestId(requestId)
                .orderId(order.getId())
                .sessionId(sessionId)
                .reasonType("SESSION_CANCELLED")
                .targetRefundAmount(500_000L)
                .previousRefundedAmount(0L)
                .refundAmount(500_000L)
                .currency("VND")
                .status(RefundBatchItem.Status.ACTION_REQUIRED)
                .idempotencyKey(requestId + ":" + order.getId())
                .feeConfigVersion("finance-v1")
                .build());

    RefundBatchServiceImpl batchService =
        new RefundBatchServiceImpl(
            orderRepository,
            orderItemRepository,
            orderCancellationRepository,
            refundBatchRepository,
            refundBatchItemRepository,
            producer,
            refundPort,
            summaryAdapter,
            mock(EventWaitingRoomRedisRepository.class),
            new RefundProperties(),
            Clock.fixed(now, ZoneOffset.UTC));

    UUID adminId = UUID.randomUUID();
    batchService.retryActionRequiredItem(batch.getId(), item.getId(), adminId);
    RefundBatchItem updated = refundBatchItemRepository.findById(item.getId()).orElseThrow();
    assertThat(updated.getStatus()).isEqualTo(RefundBatchItem.Status.PENDING);
    assertThat(updated.getManualRetryCount()).isEqualTo(1);
    assertThat(updated.getIdempotencyKey()).isEqualTo(requestId + ":" + order.getId());
    List<String> afterRetryEvents =
        jdbcTemplate.queryForList(
            "select event_type from outbox_events order by created_at asc", String.class);
    assertThat(afterRetryEvents).containsExactly("ORDER_CANCELLED", "REFUND_BATCH_RETRY_STARTED");

    assertThatThrownBy(
            () -> batchService.retryActionRequiredItem(batch.getId(), item.getId(), adminId))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.BOOKING_REFUND_ITEM_NOT_RETRYABLE);
    RefundBatchItem afterDuplicate = refundBatchItemRepository.findById(item.getId()).orElseThrow();
    assertThat(afterDuplicate.getManualRetryCount()).isEqualTo(1);
    assertThat(afterDuplicate.getIdempotencyKey()).isEqualTo(requestId + ":" + order.getId());
  }
}
