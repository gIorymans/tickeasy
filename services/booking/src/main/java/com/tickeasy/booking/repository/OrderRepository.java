package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Order;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRepository extends JpaRepository<Order, UUID> {
  List<Order> findByBuyerAccountId(UUID id);

  List<Order> findByEventId(UUID id);

  List<Order> findBySessionId(UUID id);

  long countByBuyerAccountIdAndEventIdAndStatus(UUID buyerId, UUID eventId, Order.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select o from Order o where o.id=:id")
  Optional<Order> findByIdForUpdate(@Param("id") UUID id);

  Optional<Order> findByReservationId(UUID reservationId);

  Optional<Order> findByIdAndBuyerAccountId(UUID id, UUID buyerAccountId);

  Page<Order> findByBuyerAccountId(UUID buyerAccountId, Pageable pageable);

  Page<Order> findByBuyerAccountIdAndStatus(
      UUID buyerAccountId, Order.Status status, Pageable pageable);

  /** Sales figures of one session, read through {@link #sumRefundImpactBySession}. */
  interface SessionRefundImpactView {
    UUID getSessionId();

    long getOrderCount();

    long getTicketCount();

    long getPaidAmount();

    long getRefundedAmount();

    long getPlatformFeeAmount();
  }

  /**
   * Paid orders of the sessions grouped by session. Item and cancellation sums are aggregated per
   * order first so that joining them does not multiply the order amounts.
   */
  @Query(
      value =
          """
          select o.session_id as sessionId,
                 count(*) as orderCount,
                 coalesce(sum(i.ticket_count), 0) as ticketCount,
                 coalesce(sum(o.payable_amount), 0) as paidAmount,
                 coalesce(sum(c.refunded_amount), 0) as refundedAmount,
                 coalesce(sum(i.platform_fee_amount), 0) as platformFeeAmount
          from orders o
          left join (
              select order_id, sum(quantity) as ticket_count,
                     sum(platform_fee_amount) as platform_fee_amount
              from order_items group by order_id) i on i.order_id = o.id
          left join (
              select order_id, sum(refund_amount) as refunded_amount
              from order_cancellations where status = 'COMPLETED' group by order_id) c
              on c.order_id = o.id
          where o.event_id = :eventId and o.session_id in (:sessionIds) and o.paid_at is not null
          group by o.session_id
          """,
      nativeQuery = true)
  List<SessionRefundImpactView> sumRefundImpactBySession(
      @Param("eventId") UUID eventId, @Param("sessionIds") List<UUID> sessionIds);

  /** Orders still waiting for payment whose payment time ended before {@code expiredBefore}. */
  @Query(
      """
            select o.id from Order o
            where o.status = :status and o.expiresAt <= :expiredBefore
            order by o.expiresAt
            """)
  List<UUID> findIdsByStatusAndExpiresAtBefore(
      @Param("status") Order.Status status,
      @Param("expiredBefore") Instant expiredBefore,
      Pageable pageable);

  @Query(
      """
            select o from Order o
            where o.eventId = :eventId
              and o.sessionId in :sessionIds
              and o.paidAt is not null
            order by o.createdAt asc, o.id asc
            """)
  Page<Order> findPaidByEventIdAndSessionIdIn(
      @Param("eventId") UUID eventId,
      @Param("sessionIds") Collection<UUID> sessionIds,
      Pageable pageable);
}
