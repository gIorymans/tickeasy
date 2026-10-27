package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.SeatMapException;
import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.SeatRequest;
import com.tickeasy.catalog.model.dto.seatmap.UpdateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.ZoneRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.SeatMapMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.catalog.service.SeatMapService;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;

/** Coordinates organization ownership checks and the seat-map/seat collections. */
@Service
@RequiredArgsConstructor
public class SeatMapServiceImpl implements SeatMapService {
  private static final String HEX_COLOR_PATTERN = "^#[0-9a-fA-F]{6}$";

  private final EventRepository eventRepository;
  private final EventSessionRepository eventSessionRepository;
  private final SeatMapRepository seatMapRepository;
  private final SeatRepository seatRepository;
  private final SeatMapMapper mapper;

  /** Lists all seat-map templates belonging to events owned by the current organization. */
  @Override
  public List<SeatMapResponse> list(String organizationId) {
    ObjectId orgObjectId = requireOrganization(organizationId);
    List<ObjectId> eventIds =
        eventRepository.findByOrgId(orgObjectId).stream()
            .map(Event::getId)
            .filter(java.util.Objects::nonNull)
            .toList();
    if (eventIds.isEmpty()) {
      return List.of();
    }

    List<SeatMap> maps = seatMapRepository.findByEventIdInOrderByCreatedAtDesc(eventIds);
    Map<ObjectId, List<Seat>> seatsByMap = seatsByMap(maps);
    return maps.stream().map(map -> mapper.toResponse(map, seatsByMap.get(map.getId()))).toList();
  }

  /** Creates a seat-map template only for an event owned by the current organization. */
  @Override
  public SeatMapResponse create(String organizationId, CreateSeatMapRequest request) {
    ObjectId orgObjectId = requireOrganization(organizationId);
    ObjectId eventId = parseId(request.getEventId(), "event ID");
    Event event = getOwnedEvent(orgObjectId, eventId);
    validateStructure(request.getZones(), request.getSeats());

    SeatMap saved = seatMapRepository.save(mapper.toEntity(event.getId(), request));
    List<Seat> seats = mapper.toSeats(saved.getId(), request.getSeats());
    if (!seats.isEmpty()) {
      seatRepository.saveAll(seats);
    }
    return mapper.toResponse(saved, seats);
  }

  /** Gets one seat-map after checking that its event belongs to the current organization. */
  @Override
  public SeatMapResponse get(String organizationId, String seatMapId) {
    ObjectId orgObjectId = requireOrganization(organizationId);
    SeatMap map = getOwnedMap(orgObjectId, parseId(seatMapId, "seat-map ID"));
    return mapper.toResponse(map, seatRepository.findBySeatMapId(map.getId()));
  }

  /** Replaces the editable fields and numbered seats of an unlocked seat-map template. */
  @Override
  public SeatMapResponse update(
      String organizationId, String seatMapId, UpdateSeatMapRequest request) {
    ObjectId orgObjectId = requireOrganization(organizationId);
    SeatMap map = getOwnedMap(orgObjectId, parseId(seatMapId, "seat-map ID"));
    ensureEditable(map);
    validateStructure(request.getZones(), request.getSeats());

    mapper.updateEntity(map, request.getName(), request.getZones());
    SeatMap saved = seatMapRepository.save(map);
    seatRepository.deleteBySeatMapId(saved.getId());
    List<Seat> seats = mapper.toSeats(saved.getId(), request.getSeats());
    if (!seats.isEmpty()) {
      seatRepository.saveAll(seats);
    }
    return mapper.toResponse(saved, seats);
  }

  /** Deletes an unlocked template and its numbered seats when no session uses it. */
  @Override
  public void delete(String organizationId, String seatMapId) {
    ObjectId orgObjectId = requireOrganization(organizationId);
    SeatMap map = getOwnedMap(orgObjectId, parseId(seatMapId, "seat-map ID"));
    ensureEditable(map);
    if (eventSessionRepository.existsBySeatMapId(map.getId())) {
      throw new SeatMapException("Seat map is already used by an event session");
    }
    seatRepository.deleteBySeatMapId(map.getId());
    seatMapRepository.delete(map);
  }

  private Event getOwnedEvent(ObjectId organizationId, ObjectId eventId) {
    Event event =
        eventRepository
            .findById(eventId)
            .orElseThrow(() -> new ResourceNotFoundException("Event not found"));
    if (!organizationId.equals(event.getOrgId())) {
      throw new ResourceNotFoundException("Event not found");
    }
    return event;
  }

  private SeatMap getOwnedMap(ObjectId organizationId, ObjectId seatMapId) {
    SeatMap map =
        seatMapRepository
            .findById(seatMapId)
            .orElseThrow(() -> new ResourceNotFoundException("Seat map not found"));
    getOwnedEvent(organizationId, map.getEventId());
    return map;
  }

  private void ensureEditable(SeatMap map) {
    if (map.isLocked()) {
      throw new SeatMapException("Seat map is locked and cannot be changed");
    }
  }

  private Map<ObjectId, List<Seat>> seatsByMap(List<SeatMap> maps) {
    if (maps.isEmpty()) {
      return Map.of();
    }
    List<ObjectId> mapIds = maps.stream().map(SeatMap::getId).toList();
    return seatRepository.findBySeatMapIdIn(mapIds).stream()
        .collect(Collectors.groupingBy(Seat::getSeatMapId));
  }

  private void validateStructure(List<ZoneRequest> zones, List<SeatRequest> seats) {
    Map<String, ZoneRequest> zonesById = new HashMap<>();
    for (ZoneRequest zone : zones) {
      String zoneId = zone.getId().trim();
      if (!zoneId.matches("^[A-Za-z0-9_-]+$")) {
        throw new SeatMapException("Zone ID contains unsupported characters");
      }
      if (zonesById.put(zoneId, zone) != null) {
        throw new SeatMapException("Zone IDs must be unique");
      }
      if (!zone.getColor().trim().matches(HEX_COLOR_PATTERN)) {
        throw new SeatMapException("Zone color must be a six-digit hex color");
      }
      String type = zone.getType().trim().toUpperCase();
      if (!type.equals("SEATED") && !type.equals("GA")) {
        throw new SeatMapException("Zone type must be SEATED or GA");
      }
      if (type.equals("SEATED") && zone.getCapacity() != null) {
        throw new SeatMapException("SEATED zones must not define capacity");
      }
      if (type.equals("GA") && zone.getCapacity() != null && zone.getCapacity() < 1) {
        throw new SeatMapException("GA zone capacity must be positive");
      }
    }

    List<SeatRequest> safeSeats = seats == null ? List.of() : seats;
    Set<String> positions = new HashSet<>();
    Set<String> labels = new HashSet<>();
    Set<String> seatedZoneIds =
        zonesById.values().stream()
            .filter(zone -> zone.getType().trim().equalsIgnoreCase("SEATED"))
            .map(zone -> zone.getId().trim())
            .collect(Collectors.toSet());
    Set<String> seatZoneIds = new HashSet<>();
    for (SeatRequest seat : safeSeats) {
      ZoneRequest zone = zonesById.get(seat.getZoneId().trim());
      if (zone == null || !zone.getType().trim().equalsIgnoreCase("SEATED")) {
        throw new SeatMapException("Seats can only belong to SEATED zones");
      }
      seatZoneIds.add(seat.getZoneId().trim());
      if (!positions.add(
          seat.getZoneId().trim() + "|" + seat.getRow().trim() + "|" + seat.getCol())) {
        throw new SeatMapException("Seat positions must be unique");
      }
      if (!labels.add(seat.getLabel().trim())) {
        throw new SeatMapException("Seat labels must be unique");
      }
    }
    if (!seatZoneIds.containsAll(seatedZoneIds)) {
      throw new SeatMapException("Every SEATED zone must contain at least one seat");
    }
  }

  /** The header is set by the gateway from the JWT; absence means no active organization. */
  private ObjectId requireOrganization(String organizationId) {
    if (organizationId == null || !ObjectId.isValid(organizationId)) {
      throw new ForbiddenException("No active organization for the current account");
    }
    return new ObjectId(organizationId);
  }

  private ObjectId parseId(String value, String field) {
    if (value == null || !ObjectId.isValid(value)) {
      throw new SeatMapException("Invalid " + field);
    }
    return new ObjectId(value);
  }
}
