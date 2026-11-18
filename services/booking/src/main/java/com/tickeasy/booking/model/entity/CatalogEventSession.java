package com.tickeasy.booking.model.entity;

import com.tickeasy.booking.model.value.ZoneSnapshot;
import com.tickeasy.common.enums.EventSessionStatus;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

/** Read model of one Catalog session; each session has its own seats and stock. */
@Entity
@Table(name = "catalog_event_sessions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogEventSession {

  /** Catalog session id. */
  @Id
  @Column(nullable = false, updatable = false)
  private UUID id;

  @Column(name = "event_id", nullable = false)
  private UUID eventId;

  @Column(name = "session_no", nullable = false)
  private int sessionNo;

  @Column(name = "starts_at", nullable = false)
  private Instant startsAt;

  @Column(name = "ends_at", nullable = false)
  private Instant endsAt;

  @Column(name = "checkin_opens_at")
  private Instant checkinOpensAt;

  @Column(name = "checkin_closes_at")
  private Instant checkinClosesAt;

  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 30)
  private EventSessionStatus status;

  @Column(name = "seat_map_id", length = 24)
  private String seatMapId;

  @Builder.Default
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "zones", nullable = false, columnDefinition = "jsonb")
  private List<ZoneSnapshot> zones = new ArrayList<>();

  @CreationTimestamp
  @Column(name = "created_at", nullable = false, updatable = false)
  private Instant createdAt;

  @UpdateTimestamp
  @Column(name = "updated_at", nullable = false)
  private Instant updatedAt;
}
