package com.tickeasy.ticketing.model.entity;

import com.tickeasy.ticketing.model.dto.AttendeeExportFilters;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "attendee_exports")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AttendeeExport {

  public enum Status {
    PENDING,
    PROCESSING,
    COMPLETED,
    FAILED
  }

  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "org_id", nullable = false)
  private UUID orgId;

  @Column(name = "requested_by", nullable = false)
  private UUID requestedBy;

  @Column(name = "session_id")
  private UUID sessionId;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private Status status;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "filters_json", columnDefinition = "jsonb")
  private AttendeeExportFilters filtersJson;

  @Column(name = "file_key", length = 255)
  private String fileKey;

  @Column(name = "file_name", length = 255)
  private String fileName;

  @Column(name = "row_count")
  private Integer rowCount;

  @Column(name = "error_message", length = 500)
  private String errorMessage;

  @Column(name = "created_at", nullable = false)
  private Instant createdAt;

  @Column(name = "completed_at")
  private Instant completedAt;

  @Column(name = "expires_at")
  private Instant expiresAt;

  @PrePersist
  void onCreate() {
    if (id == null) {
      id = UUID.randomUUID();
    }
    if (createdAt == null) {
      createdAt = Instant.now();
    }
  }
}
