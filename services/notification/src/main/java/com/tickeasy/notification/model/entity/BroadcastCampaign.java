package com.tickeasy.notification.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "broadcast_campaigns")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BroadcastCampaign {
  public enum Status {
    DRAFT,
    SCHEDULED,
    PROCESSING,
    COMPLETED,
    CANCELLED,
    FAILED
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "session_id")
  private UUID sessionId;

  @Column(name = "created_by", nullable = false)
  private UUID createdBy;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private NotificationTemplate.Channel channel;

  @Column(nullable = false, length = 255)
  private String title;

  @Column(length = 255)
  private String subject;

  @Column(nullable = false, columnDefinition = "text")
  private String content;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Status status;

  @Column(name = "recipient_count")
  private Integer recipientCount;

  @Column(name = "sent_count")
  private Integer sentCount;

  @Column(name = "failed_count")
  private Integer failedCount;

  @Column(name = "scheduled_at")
  private Instant scheduledAt;

  @Column(name = "started_at")
  private Instant startedAt;

  @Column(name = "completed_at")
  private Instant completedAt;

  @Column(name = "created_at")
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
