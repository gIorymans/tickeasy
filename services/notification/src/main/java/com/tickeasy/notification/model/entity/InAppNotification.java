package com.tickeasy.notification.model.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import lombok.*;

@Entity
@Table(name = "in_app_notifications")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class InAppNotification {
  public enum Type {
    ORDER,
    EVENT,
    SYSTEM,
    PAYOUT
  }

  @Id
  @GeneratedValue(strategy = GenerationType.UUID)
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "account_id", nullable = false)
  private UUID accountId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 50)
  private Type type;

  @Column(nullable = false, length = 255)
  private String title;

  @Column(nullable = false, columnDefinition = "text")
  private String body;

  @Column(name = "link_url", length = 255)
  private String linkUrl;

  @Enumerated(EnumType.STRING)
  @Column(name = "ref_type", length = 50)
  private Notification.ReferenceType refType;

  @Column(name = "ref_id")
  private UUID refId;

  @Column(name = "read_at")
  private Instant readAt;

  @Column(name = "created_at")
  private Instant createdAt;

  @PrePersist
  void onCreate() {
    if (createdAt == null) createdAt = Instant.now();
  }
}
