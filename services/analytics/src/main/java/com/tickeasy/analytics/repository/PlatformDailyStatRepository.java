package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PlatformDailyStatRepository extends JpaRepository<PlatformDailyStat, LocalDate> {
  List<PlatformDailyStat> findByReportDateBetween(LocalDate from, LocalDate to);

  List<PlatformDailyStat> findByReportDateBetweenOrderByReportDateAsc(LocalDate from, LocalDate to);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO platform_daily_stats (
                report_date,
                gmv,
                platform_fee_revenue,
                total_orders,
                tickets_sold,
                tickets_refunded,
                new_organizers_count,
                new_events_count,
                updated_at
            ) VALUES (
                :reportDate,
                :gmvDelta,
                :platformFeeRevenueDelta,
                :totalOrdersDelta,
                :ticketsSoldDelta,
                0,
                0,
                0,
                :updatedAt
            )
            ON CONFLICT (report_date) DO UPDATE SET
                gmv = COALESCE(platform_daily_stats.gmv, 0) + EXCLUDED.gmv,
                platform_fee_revenue = COALESCE(platform_daily_stats.platform_fee_revenue, 0) + EXCLUDED.platform_fee_revenue,
                total_orders = COALESCE(platform_daily_stats.total_orders, 0) + EXCLUDED.total_orders,
                tickets_sold = COALESCE(platform_daily_stats.tickets_sold, 0) + EXCLUDED.tickets_sold,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertOrderPaidDelta(
      @Param("reportDate") LocalDate reportDate,
      @Param("gmvDelta") long gmvDelta,
      @Param("platformFeeRevenueDelta") long platformFeeRevenueDelta,
      @Param("totalOrdersDelta") int totalOrdersDelta,
      @Param("ticketsSoldDelta") int ticketsSoldDelta,
      @Param("updatedAt") Instant updatedAt);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO platform_daily_stats (
                report_date,
                gmv,
                platform_fee_revenue,
                total_orders,
                tickets_sold,
                tickets_refunded,
                new_organizers_count,
                new_events_count,
                updated_at
            ) VALUES (
                :reportDate,
                0,
                0,
                0,
                0,
                :ticketsRefundedDelta,
                0,
                0,
                :updatedAt
            )
            ON CONFLICT (report_date) DO UPDATE SET
                tickets_refunded = COALESCE(platform_daily_stats.tickets_refunded, 0) + EXCLUDED.tickets_refunded,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertRefundDelta(
      @Param("reportDate") LocalDate reportDate,
      @Param("ticketsRefundedDelta") int ticketsRefundedDelta,
      @Param("updatedAt") Instant updatedAt);
}
