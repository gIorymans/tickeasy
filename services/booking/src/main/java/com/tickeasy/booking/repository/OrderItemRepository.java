package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderItemRepository extends JpaRepository<OrderItem, UUID> {
  List<OrderItem> findByOrderId(UUID id);

  List<OrderItem> findByOrderIdIn(Collection<UUID> orderIds);

  List<OrderItem> findBySessionId(UUID id);

  boolean existsBySessionIdAndSessionSeatIdAndStatus(
      UUID sessionId, String seatId, OrderItem.Status status);

  /**
   * Tickets an account holds in an event through orders in the given statuses; cancelled items no
   * longer count.
   */
  @Query(
      """
      select coalesce(sum(i.quantity), 0L) from OrderItem i, Order o
      where o.id = i.orderId
        and o.buyerAccountId = :accountId
        and o.eventId = :eventId
        and o.status in :statuses
        and (i.status is null or i.status <> :cancelledStatus)
      """)
  long sumTicketQuantity(
      @Param("accountId") UUID accountId,
      @Param("eventId") UUID eventId,
      @Param("statuses") Collection<Order.Status> statuses,
      @Param("cancelledStatus") OrderItem.Status cancelledStatus);

  /**
   * Tickets of one ticket type sold in a session through orders in the given statuses, so a
   * quantity based early bird tier knows how many of its tickets are gone.
   */
  @Query(
      """
      select coalesce(sum(i.quantity), 0L) from OrderItem i, Order o
      where o.id = i.orderId
        and i.sessionId = :sessionId
        and i.ticketClassId = :ticketTypeId
        and o.status in :statuses
        and (i.status is null or i.status <> :cancelledStatus)
      """)
  long sumSessionTicketTypeQuantity(
      @Param("sessionId") UUID sessionId,
      @Param("ticketTypeId") UUID ticketTypeId,
      @Param("statuses") Collection<Order.Status> statuses,
      @Param("cancelledStatus") OrderItem.Status cancelledStatus);

  /**
   * Items still taking stock of a session: orders in the given statuses, and orders paid then
   * cancelled, since a sold ticket never goes back on sale.
   */
  @Query(
      """
      select i.ticketClassId as ticketTypeId, i.sessionSeatId as seatId, i.quantity as quantity,
        o.status as orderStatus, o.reservationId as reservationId, o.expiresAt as expiresAt
      from OrderItem i, Order o
      where o.id = i.orderId
        and i.sessionId = :sessionId
        and (o.status in :statuses or o.paidAt is not null)
      """)
  List<TakenStock> findTakenStock(
      @Param("sessionId") UUID sessionId, @Param("statuses") Collection<Order.Status> statuses);

  interface TakenStock {
    UUID getTicketTypeId();

    /** Null for a GA item. */
    String getSeatId();

    int getQuantity();

    Order.Status getOrderStatus();

    UUID getReservationId();

    Instant getExpiresAt();
  }
}
