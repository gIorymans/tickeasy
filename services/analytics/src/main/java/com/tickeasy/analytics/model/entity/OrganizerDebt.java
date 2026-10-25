package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(
    name = "organizer_debts",
    uniqueConstraints = @UniqueConstraint(columnNames = "settlement_id"))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrganizerDebt {
  public enum Reason {
    EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION,
    BUYER_CANCELLATION_FEE_SHORTFALL
  }

  public enum Status {
    UNPAID,
    PAID
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false)
  private UUID settlementId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(nullable = false)
  private long amount;

  @Column(length = 10)
  private String currency;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 100)
  private Reason reason;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "created_at")
  private Instant createdAt;

  @Column(name = "settled_at")
  private Instant settledAt;

  @Column(columnDefinition = "text")
  private String note;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
