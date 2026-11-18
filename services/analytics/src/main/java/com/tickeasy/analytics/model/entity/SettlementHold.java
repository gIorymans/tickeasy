package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

/** One reason keeping a settlement ON_HOLD; a settlement stays held while any hold is ACTIVE. */
@Entity
@Table(
    name = "settlement_holds",
    uniqueConstraints = @UniqueConstraint(columnNames = {"reason_type", "reference_id"}))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementHold {
  public enum ReasonType {
    REFUND_REQUEST
  }

  public enum Status {
    ACTIVE,
    RELEASED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false)
  private UUID settlementId;

  @Enumerated(EnumType.STRING)
  @Column(name = "reason_type", nullable = false, length = 50)
  private ReasonType reasonType;

  @Column(name = "reference_id", nullable = false)
  private UUID referenceId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private Status status;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "released_at")
  private Instant releasedAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
