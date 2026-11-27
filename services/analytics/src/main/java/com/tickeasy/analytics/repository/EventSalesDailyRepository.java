package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.EventSalesDaily;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EventSalesDailyRepository
    extends JpaRepository<EventSalesDaily, EventSalesDaily.Id> {
  List<EventSalesDaily> findByIdEventIdAndIdSalesDateBetween(
      UUID eventId, LocalDate from, LocalDate to);

  List<EventSalesDaily> findByIdEventIdOrderByIdSalesDateAscIdTicketClassIdAsc(UUID eventId);

  List<EventSalesDaily> findByIdEventIdAndIdSalesDateBetweenOrderByIdSalesDateAscIdTicketClassIdAsc(
      UUID eventId, LocalDate from, LocalDate to);

  List<EventSalesDaily> findByIdEventIdAndIdTicketClassIdAndIdSalesDateBetweenOrderByIdSalesDateAsc(
      UUID eventId, UUID ticketClassId, LocalDate from, LocalDate to);

  @Query(
      """
      SELECT e.id.eventId,
             COALESCE(SUM(COALESCE(e.grossAmount, 0)), 0),
             COALESCE(SUM(COALESCE(e.refundedAmount, 0)), 0),
             COALESCE(SUM(COALESCE(e.netAmount, 0)), 0),
             COALESCE(SUM(COALESCE(e.ticketsSold, 0)), 0),
             COALESCE(SUM(COALESCE(e.ticketsRefunded, 0)), 0)
      FROM EventSalesDaily e
      WHERE e.id.salesDate BETWEEN :from AND :to
      GROUP BY e.id.eventId
      HAVING COALESCE(SUM(COALESCE(e.grossAmount, 0)), 0) > 0
          OR COALESCE(SUM(COALESCE(e.ticketsSold, 0)), 0) > 0
      """)
  List<Object[]> aggregateEventSalesBetween(
      @Param("from") LocalDate from, @Param("to") LocalDate to);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO event_sales_daily (
                event_id,
                ticket_class_id,
                sales_date,
                ticket_class_name,
                tickets_sold,
                tickets_refunded,
                gross_amount,
                refunded_amount,
                net_amount,
                currency,
                updated_at
            ) VALUES (
                :eventId,
                :ticketClassId,
                :salesDate,
                :ticketClassName,
                :ticketsSoldDelta,
                0,
                :grossAmountDelta,
                0,
                :netAmountDelta,
                :currency,
                :updatedAt
            )
            ON CONFLICT (event_id, ticket_class_id, sales_date) DO UPDATE SET
                ticket_class_name = COALESCE(EXCLUDED.ticket_class_name, event_sales_daily.ticket_class_name),
                tickets_sold = COALESCE(event_sales_daily.tickets_sold, 0) + EXCLUDED.tickets_sold,
                gross_amount = COALESCE(event_sales_daily.gross_amount, 0) + EXCLUDED.gross_amount,
                net_amount = COALESCE(event_sales_daily.net_amount, 0) + EXCLUDED.net_amount,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertSalesDelta(
      @Param("eventId") UUID eventId,
      @Param("ticketClassId") UUID ticketClassId,
      @Param("salesDate") LocalDate salesDate,
      @Param("ticketClassName") String ticketClassName,
      @Param("ticketsSoldDelta") int ticketsSoldDelta,
      @Param("grossAmountDelta") long grossAmountDelta,
      @Param("netAmountDelta") long netAmountDelta,
      @Param("currency") String currency,
      @Param("updatedAt") Instant updatedAt);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO event_sales_daily (
                event_id,
                ticket_class_id,
                sales_date,
                ticket_class_name,
                tickets_sold,
                tickets_refunded,
                gross_amount,
                refunded_amount,
                net_amount,
                currency,
                updated_at
            ) VALUES (
                :eventId,
                :ticketClassId,
                :salesDate,
                NULL,
                0,
                :ticketsRefundedDelta,
                0,
                :refundedAmountDelta,
                -:refundedAmountDelta,
                :currency,
                :updatedAt
            )
            ON CONFLICT (event_id, ticket_class_id, sales_date) DO UPDATE SET
                tickets_refunded = COALESCE(event_sales_daily.tickets_refunded, 0) + EXCLUDED.tickets_refunded,
                refunded_amount = COALESCE(event_sales_daily.refunded_amount, 0) + EXCLUDED.refunded_amount,
                net_amount = COALESCE(event_sales_daily.net_amount, 0) - EXCLUDED.refunded_amount,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertRefundDelta(
      @Param("eventId") UUID eventId,
      @Param("ticketClassId") UUID ticketClassId,
      @Param("salesDate") LocalDate salesDate,
      @Param("ticketsRefundedDelta") int ticketsRefundedDelta,
      @Param("refundedAmountDelta") long refundedAmountDelta,
      @Param("currency") String currency,
      @Param("updatedAt") Instant updatedAt);
}
