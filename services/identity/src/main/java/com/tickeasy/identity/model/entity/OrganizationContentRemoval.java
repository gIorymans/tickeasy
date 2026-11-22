package com.tickeasy.identity.model.entity;

import com.tickeasy.identity.model.enums.OrganizationDisplayField;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Public display content taken down by platform staff; rows are never updated. */
@Entity
@Table(name = "organization_content_removals")
@Getter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrganizationContentRemoval {

  @Id
  @Column(name = "id", updatable = false, nullable = false)
  private UUID id;

  @Column(name = "org_id", nullable = false, updatable = false)
  private UUID orgId;

  @Enumerated(EnumType.STRING)
  @Column(name = "field", nullable = false, updatable = false)
  private OrganizationDisplayField field;

  @Column(name = "reason", columnDefinition = "text", nullable = false, updatable = false)
  private String reason;

  /** The value shown to the public before the takedown (the logo key for LOGO). */
  @Column(name = "removed_value", columnDefinition = "text", updatable = false)
  private String removedValue;

  @Column(name = "removed_by", nullable = false, updatable = false)
  private UUID removedBy;

  @Column(name = "removed_at", nullable = false, updatable = false)
  private Instant removedAt;
}
