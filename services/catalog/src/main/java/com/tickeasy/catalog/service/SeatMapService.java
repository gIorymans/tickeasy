package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.DuplicateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.UpdateSeatMapRequest;
import java.util.List;

/** Application service for organization-scoped seat-map templates. */
public interface SeatMapService {
  List<SeatMapResponse> list(String organizationId);

  SeatMapResponse create(String organizationId, CreateSeatMapRequest request);

  SeatMapResponse get(String organizationId, String seatMapId);

  SeatMapResponse update(String organizationId, String seatMapId, UpdateSeatMapRequest request);

  void delete(String organizationId, String seatMapId);

  /** Copies zones and seats into a new unlocked template in the source event. */
  SeatMapResponse duplicate(
      String organizationId, String seatMapId, DuplicateSeatMapRequest request);
}
