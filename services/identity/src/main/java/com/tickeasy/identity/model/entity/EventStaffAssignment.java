package com.tickeasy.identity.model.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.EqualsAndHashCode;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "event_staff_assignments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EventStaffAssignment {

  @EmbeddedId private EventStaffAssignmentId id;

  /** Account id that assigned this staff member (nullable). */
  @Column(name = "assigned_by")
  private UUID assignedBy;

  @Column(name = "assigned_at", nullable = false)
  private Instant assignedAt;

  @Embeddable
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @EqualsAndHashCode
  public static class EventStaffAssignmentId implements Serializable {

    @Column(name = "membership_id", nullable = false)
    private UUID membershipId;

    /** References event from Catalog Service (cross-service, no FK constraint). */
    @Column(name = "event_id", nullable = false)
    private UUID eventId;
  }
}
