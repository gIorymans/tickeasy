package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

/** Immutable audit of an approval withdrawn before payout; it never authorizes a payout. */
@Entity
@Table(name = "settlement_approval_revocations")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SettlementApprovalRevocation {
  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "settlement_id", nullable = false, updatable = false)
  private UUID settlementId;

  @Column(name = "approved_by", updatable = false)
  private UUID approvedBy;

  @Column(name = "approved_at", updatable = false)
  private Instant approvedAt;

  @Column(name = "revoked_at", nullable = false, updatable = false)
  private Instant revokedAt;

  @Column(name = "revoke_reason", nullable = false, length = 255, updatable = false)
  private String revokeReason;

  @Column(name = "refund_request_id", updatable = false)
  private UUID refundRequestId;
}
