package com.tickeasy.booking.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.booking.service.support.SaleRules;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

/**
 * Sprint 2, Booking, unit test: "Hạn mức vé mỗi tài khoản tính cả vé PAID, PENDING_PAYMENT và
 * HELD", PostgreSQL part. The JPQL of OrderItemRepository.sumTicketQuantity cannot run on a mock,
 * so it runs against PostgreSQL 17 migrated by Flyway (same setup as BookingMigrationIT); every
 * test rolls back. Script: docs/04-testing/scripts/s2-booking-account-limit-unit-case.md
 */
@DataJpaTest
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class OrderItemAccountLimitQueryTest {

  @Container @ServiceConnection
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  @Autowired private OrderRepository orders;
  @Autowired private OrderItemRepository orderItems;

  private final UUID buyer = UUID.randomUUID();
  private final UUID eventId = UUID.randomUUID();

  private Order order(UUID account, UUID event, Order.Status status) {
    return orders.saveAndFlush(
        Order.builder()
            .buyerAccountId(account)
            .eventId(event)
            .orgId(UUID.randomUUID())
            .sessionId(UUID.randomUUID())
            .sessionStartAt(Instant.now().plus(2, ChronoUnit.DAYS))
            .status(status)
            .subtotalAmount(100_000)
            .payableAmount(100_000)
            .refundPolicySnapshot(
                RefundPolicySnapshot.builder().type("NONE").version("1").tiers(List.of()).build())
            .build());
  }

  private void item(Order order, int quantity, OrderItem.Status status) {
    orderItems.saveAndFlush(
        OrderItem.builder()
            .orderId(order.getId())
            .sessionId(order.getSessionId())
            .ticketClassId(UUID.randomUUID())
            .quantity(quantity)
            .listPrice(100_000)
            .salePrice(100_000)
            .paidPrice(100_000)
            .platformFeeRateBp(500)
            .platformFeeAmount(5_000)
            .status(status)
            .build());
  }

  private long count() {
    return orderItems.sumTicketQuantity(
        buyer, eventId, SaleRules.LIMITED_ORDER_STATUSES, OrderItem.Status.CANCELLED);
  }

  @Test
  @DisplayName("Q1: tài khoản chưa có đơn nào trong sự kiện thì đếm được 0")
  void noOrdersCountsZero() {
    assertThat(count()).isZero();
  }

  @Test
  @DisplayName(
      "Q2: cộng vé của đơn PAID và PENDING_PAYMENT, bỏ đơn/dòng khác và tài khoản/sự kiện khác")
  void sumsPaidAndPendingPaymentOnly() {
    Order paid = order(buyer, eventId, Order.Status.PAID);
    item(paid, 1, OrderItem.Status.VALID);
    item(paid, 1, null);
    item(paid, 1, OrderItem.Status.CANCELLED);

    Order pending = order(buyer, eventId, Order.Status.PENDING_PAYMENT);
    item(pending, 2, OrderItem.Status.VALID);

    item(order(buyer, eventId, Order.Status.CANCELLED), 3, OrderItem.Status.VALID);
    item(order(buyer, eventId, Order.Status.DRAFT), 1, OrderItem.Status.VALID);
    item(order(UUID.randomUUID(), eventId, Order.Status.PAID), 5, OrderItem.Status.VALID);
    item(order(buyer, UUID.randomUUID(), Order.Status.PAID), 5, OrderItem.Status.VALID);

    // PAID: 1 VALID + 1 without status; PENDING_PAYMENT: 2.
    assertThat(count()).isEqualTo(4);
  }
}
