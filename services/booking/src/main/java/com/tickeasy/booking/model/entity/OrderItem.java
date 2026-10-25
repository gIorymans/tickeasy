package com.tickeasy.booking.model.entity;

import jakarta.persistence.*;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "order_items")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrderItem {
  public enum Status {
    VALID,
    CANCELLED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "order_id", nullable = false)
  private UUID orderId;

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  @Column(name = "ticket_class_id", nullable = false)
  private UUID ticketClassId;

  @Column(name = "ticket_class_name", length = 255)
  private String ticketClassName;

  @Column(name = "session_seat_id", length = 100)
  private String sessionSeatId;

  @Column(name = "seat_label", length = 50)
  private String seatLabel;

  @Builder.Default
  @Column(nullable = false)
  private int quantity = 1;

  @Column(name = "list_price", nullable = false)
  private long listPrice;

  @Column(name = "sale_price", nullable = false)
  private long salePrice;

  @Column(name = "paid_price", nullable = false)
  private long paidPrice;

  @Column(name = "discount_allocated")
  private Long discountAllocated;

  @Column(name = "platform_fee_rate_bp", nullable = false)
  private int platformFeeRateBp;

  @Column(name = "platform_fee_amount", nullable = false)
  private long platformFeeAmount;

  @Enumerated(EnumType.STRING)
  @Column(length = 50)
  private Status status;
}
