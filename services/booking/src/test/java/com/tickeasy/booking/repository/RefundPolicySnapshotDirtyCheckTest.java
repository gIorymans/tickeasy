package com.tickeasy.booking.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.common.enums.EventStatus;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.BeforeEach;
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
 * Reading an entity that holds a refund policy snapshot (jsonb) must not write it back. Without
 * value equality on the snapshot, Hibernate saw every loaded copy as changed and rewrote the whole
 * row at each flush: during the phase 7 load test (2026-11-30) every order rewrote its event's
 * {@code catalog_events} row, and buyers of one event queued on that row lock (p95 2-3 s).
 */
@DataJpaTest(properties = "spring.jpa.properties.hibernate.generate_statistics=true")
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class RefundPolicySnapshotDirtyCheckTest {

  @Container @ServiceConnection
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  @Autowired private CatalogEventRepository events;
  @Autowired private OrderRepository orders;
  @Autowired private EntityManager entityManager;

  private Statistics statistics;

  @BeforeEach
  void enableStatistics() {
    statistics =
        entityManager.getEntityManagerFactory().unwrap(SessionFactory.class).getStatistics();
  }

  private static RefundPolicySnapshot policy() {
    return RefundPolicySnapshot.builder()
        .type("TIERED")
        .version("2")
        .configVersion("7")
        .tiers(
            List.of(
                RefundPolicySnapshot.Tier.builder()
                    .minHoursBeforeSession(72)
                    .refundRateBp(8000)
                    .build(),
                RefundPolicySnapshot.Tier.builder()
                    .minHoursBeforeSession(24)
                    .refundRateBp(5000)
                    .build()))
        .build();
  }

  /** Stores the entity, then forgets it so the next read loads a fresh copy from the database. */
  private void storeAndForget(Object entity) {
    entityManager.persist(entity);
    entityManager.flush();
    entityManager.clear();
    statistics.clear();
  }

  @Test
  @DisplayName("Đọc sự kiện có chính sách hoàn tiền rồi flush không sinh UPDATE catalog_events")
  void readingEventDoesNotRewriteIt() {
    UUID eventId = UUID.randomUUID();
    Instant now = Instant.now();
    storeAndForget(
        CatalogEvent.builder()
            .id(eventId)
            .orgId(UUID.randomUUID())
            .slug("dirty-check-" + eventId)
            .nameVi("Sự kiện kiểm tra")
            .status(EventStatus.PUBLISHED)
            .saleStartAt(now.minus(1, ChronoUnit.DAYS))
            .saleEndAt(now.plus(30, ChronoUnit.DAYS))
            .feeRateBp(500)
            .currency("VND")
            .refundPolicySnapshot(policy())
            .approvedAt(now)
            .catalogRevision(1)
            .build());

    CatalogEvent loaded = events.findById(eventId).orElseThrow();
    assertThat(loaded.getRefundPolicySnapshot().getTiers()).hasSize(2);
    entityManager.flush();

    assertThat(statistics.getEntityUpdateCount()).isZero();
  }

  @Test
  @DisplayName("Đọc đơn hàng có chính sách hoàn tiền rồi flush không sinh UPDATE orders")
  void readingOrderDoesNotRewriteIt() {
    Order order =
        Order.builder()
            .buyerAccountId(UUID.randomUUID())
            .eventId(UUID.randomUUID())
            .orgId(UUID.randomUUID())
            .sessionId(UUID.randomUUID())
            .sessionStartAt(Instant.now().plus(2, ChronoUnit.DAYS))
            .status(Order.Status.PENDING_PAYMENT)
            .subtotalAmount(100_000)
            .payableAmount(100_000)
            .refundPolicySnapshot(policy())
            .build();
    storeAndForget(order);

    orders.findById(order.getId()).orElseThrow();
    entityManager.flush();

    assertThat(statistics.getEntityUpdateCount()).isZero();
  }
}
