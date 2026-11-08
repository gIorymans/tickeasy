package com.tickeasy.identity.model.entity;

import com.tickeasy.common.model.BaseEntity;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** Invitation for an email address to join an organization with a preselected role. */
@Entity
@Table(name = "organization_invitations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrganizationInvitation extends BaseEntity {

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  /** Trimmed lowercase email; the invitation is bound to this address, not to an account. */
  @Column(name = "email", nullable = false)
  private String email;

  @Column(name = "role_id", nullable = false)
  private UUID roleId;

  /** SHA-256 of the emailed token; the plain token is never stored. */
  @Column(name = "token_hash", nullable = false, unique = true)
  private String tokenHash;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false)
  @Builder.Default
  private OrganizationInvitationStatus status = OrganizationInvitationStatus.PENDING;

  @Column(name = "invited_by", nullable = false)
  private UUID invitedBy;

  @Column(name = "expires_at", nullable = false)
  private Instant expiresAt;

  @Column(name = "last_sent_at", nullable = false)
  private Instant lastSentAt;

  @Column(name = "send_count", nullable = false)
  @Builder.Default
  private int sendCount = 1;

  @Column(name = "responded_at")
  private Instant respondedAt;

  @Column(name = "revoked_by")
  private UUID revokedBy;

  @Column(name = "revoked_at")
  private Instant revokedAt;

  /** Status as seen by clients: an open invitation past its expiry is EXPIRED. */
  public OrganizationInvitationStatus effectiveStatus(Instant now) {
    if (status == OrganizationInvitationStatus.PENDING && !expiresAt.isAfter(now)) {
      return OrganizationInvitationStatus.EXPIRED;
    }
    return status;
  }
}
