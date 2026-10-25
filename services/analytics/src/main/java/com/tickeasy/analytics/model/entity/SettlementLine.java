package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "settlement_lines")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementLine {
  public enum Type {
    TICKET_SALE,
    ORGANIZER_FUNDED_DISCOUNT,
    PLATFORM_FUNDED_DISCOUNT,
    PLATFORM_MARKETING_SUBSIDY,
    BUYER_CANCELLATION_RETENTION,
    PLATFORM_FEE,
    GATEWAY_PAYMENT_FEE,
    GATEWAY_REFUND_FEE,
    REFUND_TO_BUYER,
    ORGANIZER_CANCELLATION_LIABILITY
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false)
  private UUID settlementId;

  @Enumerated(EnumType.STRING)
  @Column(name = "item_type", nullable = false, length = 50)
  private Type itemType;

  @Column(name = "session_id")
  private UUID sessionId;

  @Column(name = "ticket_class_id")
  private UUID ticketClassId;

  @Column(name = "session_name", length = 255)
  private String sessionName;

  @Column(name = "session_start_at")
  private Instant sessionStartAt;

  @Column(name = "ticket_class_name", length = 100)
  private String ticketClassName;

  private Integer quantity;

  @Column(name = "unit_price")
  private Long unitPrice;

  @Column(nullable = false)
  private long amount;

  @Column(length = 10)
  private String currency;

  @Column(length = 255)
  private String description;
}
