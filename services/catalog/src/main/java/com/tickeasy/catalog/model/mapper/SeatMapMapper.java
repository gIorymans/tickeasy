package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.SeatRequest;
import com.tickeasy.catalog.model.dto.seatmap.ZoneRequest;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps the Mongo seat-map aggregate and its separate seat collection to API DTOs. */
@Component
public class SeatMapMapper {

  /** Creates the seat-map document; structural validation is performed by the service. */
  public SeatMap toEntity(UUID organizationId, UUID eventId, CreateSeatMapRequest request) {
    return SeatMap.builder()
        .orgId(organizationId)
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
    return toResponse(entity, seats, 0);
  }

  /** Maps a seat-map, its numbered seats and the number of events using it. */
  public SeatMapResponse toResponse(SeatMap entity, List<Seat> seats, long usedByEventCount) {
    List<SeatMapResponse.ZoneResponse> zones =
        entity.getZones() == null
            ? List.of()
            : entity.getZones().stream().map(this::toZoneResponse).toList();
    List<SeatMapResponse.SeatResponse> seatResponses =
        seats == null ? List.of() : seats.stream().map(this::toSeatResponse).toList();
    return SeatMapResponse.builder()
        .id(entity.getId().toHexString())
        .eventId(entity.getEventId() == null ? null : entity.getEventId().toString())
        .name(entity.getName())
        .zones(zones)
        .locked(entity.isLocked())
        .usedByEventCount(usedByEventCount)
        .createdAt(entity.getCreatedAt())
        .seats(seatResponses)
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
                    .x(request.getX())
                    .y(request.getY())
                    .build())
        .toList();
  }

  /** Builds an unlocked copy of the source map with the same zones and a new identifier. */
  public SeatMap copyOf(SeatMap source, String name) {
    List<SeatMap.Zone> zones = source.getZones().stream().map(this::copyZone).toList();
    return SeatMap.builder()
        .id(new ObjectId())
        .orgId(source.getOrgId())
        .eventId(source.getEventId())
        .name(name.trim())
        .locked(false)
        .zones(zones)
        .build();
  }

  /** Builds the locked per-session copy of a template, owned by the event that sells it. */
  public SeatMap toSnapshot(SeatMap template, UUID eventId) {
    return SeatMap.builder()
        .id(new ObjectId())
        .eventId(eventId)
        .name(template.getName())
        .zones(template.getZones())
        .locked(true)
        .snapshot(true)
        .createdAt(Instant.now())
        .build();
  }

  /** Copies numbered seats under independent identifiers into the copied map. */
  public List<Seat> copySeats(List<Seat> sourceSeats, SeatMap copy) {
    return sourceSeats.stream()
        .map(
            seat ->
                Seat.builder()
                    .id(new ObjectId())
                    .seatMapId(copy.getId())
                    .zoneId(seat.getZoneId())
                    .row(seat.getRow())
                    .col(seat.getCol())
                    .label(seat.getLabel())
                    .x(seat.getX())
                    .y(seat.getY())
                    .build())
        .toList();
  }

  private List<SeatMap.Zone> toZones(List<ZoneRequest> requests) {
    return requests.stream().map(this::toZone).toList();
  }

  private SeatMap.Zone toZone(ZoneRequest request) {
    return SeatMap.Zone.builder()
        .id(request.getId())
        .name(request.getName().trim())
        .color(request.getColor())
        .type(SeatMap.Zone.Type.valueOf(request.getType()))
        .capacity(request.getCapacity())
        .build();
  }

  private SeatMap.Zone copyZone(SeatMap.Zone zone) {
    return SeatMap.Zone.builder()
        .id(zone.getId())
        .name(zone.getName())
        .color(zone.getColor())
        .type(zone.getType())
        .capacity(zone.getCapacity())
        .build();
  }

  private SeatMapResponse.ZoneResponse toZoneResponse(SeatMap.Zone zone) {
    return SeatMapResponse.ZoneResponse.builder()
        .id(zone.getId())
        .name(zone.getName())
        .color(zone.getColor())
        .type(zone.getType().name())
        .capacity(zone.getCapacity())
        .build();
  }

  private SeatMapResponse.SeatResponse toSeatResponse(Seat seat) {
    return SeatMapResponse.SeatResponse.builder()
        .id(seat.getId().toHexString())
        .zoneId(seat.getZoneId())
        .row(seat.getRow())
        .col(seat.getCol())
        .label(seat.getLabel())
        .x(seat.getX())
        .y(seat.getY())
        .build();
  }
}
