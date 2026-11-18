package com.tickeasy.booking.model.entity;

import com.tickeasy.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Read model of one seat of a session seat map. The generated surrogate id lets thousands of new
 * seats be inserted without a lookup per seat.
 */
@Entity
@Table(
    name = "catalog_session_seats",
    uniqueConstraints = @UniqueConstraint(columnNames = {"session_id", "seat_id"}))
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogSessionSeat extends BaseEntity {

  @Column(name = "session_id", nullable = false)
  private UUID sessionId;

  /** Catalog seat id (MongoDB ObjectId). */
  @Column(name = "seat_id", nullable = false, length = 24)
  private String seatId;

  @Column(name = "zone_id", nullable = false, length = 100)
  private String zoneId;

  /** NUMBERED ticket type selling the zone of the seat; null if none sells it. */
  @Column(name = "ticket_type_id")
  private UUID ticketTypeId;

  @Column(name = "row_label", length = 20)
  private String rowLabel;

  @Column(name = "col_number")
  private Integer colNumber;

  @Column(nullable = false, length = 50)
  private String label;

  /** Editor canvas position; null for seats created before layouts were stored. */
  @Column(name = "x")
  private Integer x;

  @Column(name = "y")
  private Integer y;
}
