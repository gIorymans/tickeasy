package com.tickeasy.catalog.service.support;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.SeatMapMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.common.exception.ErrorCode;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/**
 * Gives each session its own locked copy of an organization's seat-map template, so later edits of
 * the template or of other sessions never change the seats a session sells.
 */
@Component
@RequiredArgsConstructor
public class SeatMapSnapshotter {
  private final SeatMapRepository seatMaps;
  private final SeatRepository seats;
  private final EventRepository events;
  private final SeatMapMapper mapper;

  /**
   * Returns a template owned by the event's organization, directly or through an undeleted event.
   *
   * @throws EventException {@code CATALOG_SEAT_MAP_NOT_FOUND} if it is missing or owned elsewhere
   */
  public SeatMap requireTemplate(Event event, ObjectId seatMapId) {
    SeatMap map =
        seatMaps
            .findById(seatMapId)
            .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND));
    if (event.getOrgId().equals(map.getOrgId())) {
      return map;
    }
    if (map.getEventId() == null) {
      throw new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND);
    }
    events
        .findByIdAndOrgIdAndDeletedAtIsNull(map.getEventId(), event.getOrgId())
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND));
    return map;
  }

  /** Locks the template so every session snapshots the same configuration. */
  public void lock(ObjectId seatMapId) {
    seatMaps.lockById(seatMapId);
  }

  /** Copies the template and its seats under new identifiers; returns the snapshot's ID. */
  public ObjectId snapshot(Event event, SeatMap template) {
    SeatMap snapshot = mapper.toSnapshot(template, event.getId());
    List<Seat> copies = mapper.copySeats(seats.findBySeatMapId(template.getId()), snapshot);
    seatMaps.insert(snapshot);
    if (!copies.isEmpty()) {
      seats.insert(copies);
    }
    return snapshot.getId();
  }
}
