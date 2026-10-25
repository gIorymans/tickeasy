package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.*;
import lombok.*;

@Entity
@Table(name = "platform_daily_stats")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformDailyStat {
  @Id
  @Column(name = "report_date", nullable = false, updatable = false)
  private LocalDate reportDate;

  private Long gmv;

  @Column(name = "platform_fee_revenue")
  private Long platformFeeRevenue;

  @Column(name = "total_orders")
  private Integer totalOrders;

  @Column(name = "tickets_sold")
  private Integer ticketsSold;

  @Column(name = "tickets_refunded")
  private Integer ticketsRefunded;

  @Column(name = "new_organizers_count")
  private Integer newOrganizersCount;

  @Column(name = "new_events_count")
  private Integer newEventsCount;

  @Column(name = "updated_at")
  private Instant updatedAt;
}
