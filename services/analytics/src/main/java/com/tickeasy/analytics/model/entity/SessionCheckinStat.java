package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "session_checkin_stats")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SessionCheckinStat {
  @Id
  @Column(name = "session_id", nullable = false, updatable = false)
  private UUID sessionId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "total_tickets")
  private Integer totalTickets;

  @Column(name = "checked_in_tickets")
  private Integer checkedInTickets;

  @Column(name = "updated_at")
  private Instant updatedAt;
}
