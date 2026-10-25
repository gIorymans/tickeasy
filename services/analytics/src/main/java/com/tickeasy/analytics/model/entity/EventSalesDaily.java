package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.*;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "event_sales_daily")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EventSalesDaily {
  @EmbeddedId private Id id;

  @Column(name = "ticket_class_name", length = 100)
  private String ticketClassName;

  @Column(name = "tickets_sold")
  private Integer ticketsSold;

  @Column(name = "tickets_refunded")
  private Integer ticketsRefunded;

  @Column(name = "gross_amount")
  private Long grossAmount;

  @Column(name = "refunded_amount")
  private Long refundedAmount;

  @Column(name = "net_amount")
  private Long netAmount;

  @Column(length = 10)
  private String currency;

  @Column(name = "updated_at")
  private Instant updatedAt;

  @Embeddable
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @EqualsAndHashCode
  public static class Id implements Serializable {
    @Column(name = "event_id", nullable = false)
    private UUID eventId;

    @Column(name = "ticket_class_id", nullable = false)
    private UUID ticketClassId;

    @Column(name = "sales_date", nullable = false)
    private LocalDate salesDate;
  }
}
