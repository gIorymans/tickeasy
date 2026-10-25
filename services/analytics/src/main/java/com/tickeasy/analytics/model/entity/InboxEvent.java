package com.tickeasy.analytics.model.entity;

import jakarta.persistence.*;
import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "inbox_events")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InboxEvent {
  @EmbeddedId private Id id;

  @Column(name = "event_type", nullable = false, length = 100)
  private String eventType;

  @Column(name = "received_at")
  private Instant receivedAt;

  @Column(name = "processed_at")
  private Instant processedAt;

  @PrePersist
  void onCreate() {
    if (receivedAt == null) receivedAt = Instant.now();
  }

  @Embeddable
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @EqualsAndHashCode
  public static class Id implements Serializable {
    @Column(nullable = false, length = 100)
    private String consumer;

    @Column(name = "event_id", nullable = false)
    private UUID eventId;
  }
}
