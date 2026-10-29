package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.SeatRequest;
import com.tickeasy.catalog.model.dto.seatmap.ZoneRequest;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps the Mongo seat-map aggregate and its separate seat collection to API DTOs. */
@Component
public class SeatMapMapper {

  /** Creates the seat-map document; structural validation is performed by the service. */
  public SeatMap toEntity(UUID eventId, CreateSeatMapRequest request) {
    return SeatMap.builder()
        .eventId(eventId)
        .name(request.getName().trim())
        .zones(toZones(request.getZones()))
        .locked(false)
        .build();
  }

  /** Applies the full replacement fields to an existing document. */
  public void updateEntity(SeatMap entity, String name, List<ZoneRequest> zones) {
    entity.setName(name.trim());
    entity.setZones(toZones(zones));
  }

  /** Maps a seat-map and its numbered seats into the public response. */
  public SeatMapResponse toResponse(SeatMap entity, List<Seat> seats) {
    return SeatMapResponse.builder()
        .id(entity.getId().toHexString())
        .eventId(entity.getEventId().toString())
        .name(entity.getName())
        .zones(
            entity.getZones() == null
                ? List.of()
                : entity.getZones().stream()
                    .map(
                        zone ->
                            SeatMapResponse.ZoneResponse.builder()
                                .id(zone.getId())
                                .name(zone.getName())
                                .color(zone.getColor())
                                .type(zone.getType().name())
                                .capacity(zone.getCapacity())
                                .build())
                    .toList())
        .locked(entity.isLocked())
        .createdAt(entity.getCreatedAt())
        .seats(
            seats == null
                ? List.of()
                : seats.stream()
                    .map(
                        seat ->
                            SeatMapResponse.SeatResponse.builder()
                                .id(seat.getId().toHexString())
                                .zoneId(seat.getZoneId())
                                .row(seat.getRow())
                                .col(seat.getCol())
                                .label(seat.getLabel())
                                .build())
                    .toList())
        .build();
  }

  /** Creates the separate seat documents for a saved map. */
  public List<Seat> toSeats(ObjectId seatMapId, List<SeatRequest> requests) {
    if (requests == null) {
      return List.of();
    }
    return requests.stream()
        .map(
            request ->
                Seat.builder()
                    .seatMapId(seatMapId)
                    .zoneId(request.getZoneId().trim())
                    .row(request.getRow().trim())
                    .col(request.getCol())
                    .label(request.getLabel().trim())
                    .build())
        .toList();
  }

  private List<SeatMap.Zone> toZones(List<ZoneRequest> requests) {
    return requests.stream()
        .map(
            request ->
                SeatMap.Zone.builder()
                    .id(request.getId().trim())
                    .name(request.getName().trim())
                    .color(request.getColor().trim())
                    .type(parseZoneType(request.getType()))
                    .capacity(request.getCapacity())
                    .build())
        .toList();
  }

  private SeatMap.Zone.Type parseZoneType(String type) {
    try {
      return SeatMap.Zone.Type.valueOf(type.trim().toUpperCase());
    } catch (IllegalArgumentException exception) {
      throw new IllegalArgumentException("Zone type must be SEATED or GA");
    }
  }
}
