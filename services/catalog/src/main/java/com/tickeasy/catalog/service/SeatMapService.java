package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.DuplicateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.UpdateSeatMapRequest;
import java.util.List;
import java.util.UUID;

/**
 * Application service for organization-scoped seat-map templates. A seat map the organization does
 * not own is reported as not found, exactly like a missing one.
 */
public interface SeatMapService {
  /** Lists all seat-map templates of events owned by the organization, newest first. */
  List<SeatMapResponse> list(UUID organizationId);

  /**
   * Creates a template for an event owned by the organization.
   *
   * @throws com.tickeasy.catalog.exception.SeatMapException if the event is not owned or the zones
   *     and seats are inconsistent
   */
  SeatMapResponse create(UUID organizationId, CreateSeatMapRequest request);

  /**
   * Reads one template with its numbered seats.
   *
   * @param seatMapId 24-hex ObjectId, already validated by the web layer
   * @throws com.tickeasy.catalog.exception.SeatMapException if the template is not found
   */
  SeatMapResponse get(UUID organizationId, String seatMapId);

  /**
   * Replaces the name, zones and seats of an unlocked template.
   *
   * @throws com.tickeasy.catalog.exception.SeatMapException if the template is missing, locked or
   *     the zones and seats are inconsistent
   */
  SeatMapResponse update(UUID organizationId, String seatMapId, UpdateSeatMapRequest request);

  /**
   * Deletes an unlocked template that no session uses, with its seats.
   *
   * @throws com.tickeasy.catalog.exception.SeatMapException if the template is missing, locked or
   *     in use
   */
  void delete(UUID organizationId, String seatMapId);

  /**
   * Copies zones and seats, even from a locked source, into a new unlocked template in the source
   * event. The actor must be the organization manager or a manager assigned to that event.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor lacks that access
   */
  SeatMapResponse duplicate(
      UUID organizationId, UUID actorId, String seatMapId, DuplicateSeatMapRequest request);
}
