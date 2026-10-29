package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.SeatMapException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.DuplicateSeatMapRequest;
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
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.ErrorCode;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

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
  private final OrganizationEventAccessAdapter access;

  /** Lists all seat-map templates belonging to events owned by the current organization. */
  @Override
  public List<SeatMapResponse> list(String organizationId) {
    UUID orgObjectId = requireOrganization(organizationId);
    List<UUID> eventIds =
        eventRepository.findByOrgIdAndDeletedAtIsNull(orgObjectId).stream()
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
    UUID orgObjectId = requireOrganization(organizationId);
    UUID eventId = parseEventId(request.getEventId());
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
    UUID orgObjectId = requireOrganization(organizationId);
    SeatMap map =
        getOwnedMap(orgObjectId, parseId(seatMapId, ErrorCode.CATALOG_SEAT_MAP_ID_INVALID));
    return mapper.toResponse(map, seatRepository.findBySeatMapId(map.getId()));
  }

  /** Replaces the editable fields and numbered seats of an unlocked seat-map template. */
  @Override
  @Transactional("catalogTransactionManager")
  public SeatMapResponse update(
      String organizationId, String seatMapId, UpdateSeatMapRequest request) {
    UUID orgObjectId = requireOrganization(organizationId);
    SeatMap map =
        getOwnedMap(orgObjectId, parseId(seatMapId, ErrorCode.CATALOG_SEAT_MAP_ID_INVALID));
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
  @Transactional("catalogTransactionManager")
  public void delete(String organizationId, String seatMapId) {
    UUID orgObjectId = requireOrganization(organizationId);
    SeatMap map =
        getOwnedMap(orgObjectId, parseId(seatMapId, ErrorCode.CATALOG_SEAT_MAP_ID_INVALID));
    ensureEditable(map);
    if (eventSessionRepository.existsBySeatMapId(map.getId())) {
      throw new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_IN_USE);
    }
    seatRepository.deleteBySeatMapId(map.getId());
    seatMapRepository.delete(map);
  }

  /** Copies even a locked source; new map and seat identifiers are independent. */
  @Override
  public SeatMapResponse duplicate(
      String organizationId, String seatMapId, DuplicateSeatMapRequest request) {
    SeatMap source =
        getOwnedMap(
            requireOrganization(organizationId),
            parseId(seatMapId, ErrorCode.CATALOG_SEAT_MAP_ID_INVALID));
    var actor = UserContextHolder.get();
    if (actor == null) throw new SeatMapException(ErrorCode.UNAUTHORIZED);
    var current = access.resolve(requireOrganization(organizationId), actor.getUserId());
    if (!"ORG_MANAGER".equals(current.role())
        && !("EVENT_MANAGER".equals(current.role())
            && current.assignedEventIds().contains(source.getEventId()))) {
      throw new SeatMapException(ErrorCode.FORBIDDEN);
    }
    List<Seat> sourceSeats = seatRepository.findBySeatMapId(source.getId());
    SeatMap copy =
        SeatMap.builder()
            .id(new ObjectId())
            .eventId(source.getEventId())
            .name(request.getName().trim())
            .locked(false)
            .zones(
                source.getZones().stream()
                    .map(
                        zone ->
                            SeatMap.Zone.builder()
                                .id(zone.getId())
                                .name(zone.getName())
                                .color(zone.getColor())
                                .type(zone.getType())
                                .capacity(zone.getCapacity())
                                .build())
                    .toList())
            .build();
    List<Seat> seats =
        sourceSeats.stream()
            .map(
                seat ->
                    Seat.builder()
                        .id(new ObjectId())
                        .seatMapId(copy.getId())
                        .zoneId(seat.getZoneId())
                        .row(seat.getRow())
                        .col(seat.getCol())
                        .label(seat.getLabel())
                        .build())
            .toList();
    // Insert the parent last so a failed seat insertion never exposes a partial template.
    try {
      if (!seats.isEmpty()) seatRepository.insert(seats);
      getOwnedEvent(requireOrganization(organizationId), source.getEventId());
      seatMapRepository.insert(copy);
    } catch (RuntimeException exception) {
      try {
        seatRepository.deleteBySeatMapId(copy.getId());
      } catch (RuntimeException cleanupFailure) {
        exception.addSuppressed(cleanupFailure);
      }
      throw exception;
    }
    return mapper.toResponse(copy, seats);
  }

  private Event getOwnedEvent(UUID organizationId, UUID eventId) {
    Event event =
        eventRepository
            .findById(eventId)
            .filter(candidate -> candidate.getDeletedAt() == null)
            .orElseThrow(() -> new SeatMapException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
    if (!organizationId.equals(event.getOrgId())) {
      throw new SeatMapException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    }
    return event;
  }

  private SeatMap getOwnedMap(UUID organizationId, ObjectId seatMapId) {
    SeatMap map =
        seatMapRepository
            .findById(seatMapId)
            .orElseThrow(() -> new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND));
    // Missing and foreign-owned maps must expose the same error code.
    eventRepository
        .findById(map.getEventId())
        .filter(event -> event.getDeletedAt() == null)
        .filter(event -> organizationId.equals(event.getOrgId()))
        .orElseThrow(() -> new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND));
    return map;
  }

  private void ensureEditable(SeatMap map) {
    if (map.isLocked()) {
      throw new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_LOCKED);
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
        throw new SeatMapException(ErrorCode.CATALOG_ZONE_ID_INVALID);
      }
      if (zonesById.put(zoneId, zone) != null) {
        throw new SeatMapException(ErrorCode.CATALOG_ZONE_ID_DUPLICATED);
      }
      if (!zone.getColor().trim().matches(HEX_COLOR_PATTERN)) {
        throw new SeatMapException(ErrorCode.CATALOG_ZONE_COLOR_INVALID);
      }
      String type = zone.getType().trim().toUpperCase();
      if (!type.equals("SEATED") && !type.equals("GA")) {
        throw new SeatMapException(ErrorCode.CATALOG_ZONE_TYPE_INVALID);
      }
      if (type.equals("SEATED") && zone.getCapacity() != null) {
        throw new SeatMapException(ErrorCode.CATALOG_SEATED_CAPACITY_NOT_ALLOWED);
      }
      if (type.equals("GA") && zone.getCapacity() != null && zone.getCapacity() < 1) {
        throw new SeatMapException(ErrorCode.CATALOG_GA_CAPACITY_INVALID);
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
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_ZONE_INVALID);
      }
      seatZoneIds.add(seat.getZoneId().trim());
      if (!positions.add(
          seat.getZoneId().trim() + "|" + seat.getRow().trim() + "|" + seat.getCol())) {
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_POSITION_DUPLICATED);
      }
      if (!labels.add(seat.getLabel().trim())) {
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_LABEL_DUPLICATED);
      }
    }
    if (!seatZoneIds.containsAll(seatedZoneIds)) {
      throw new SeatMapException(ErrorCode.CATALOG_SEATED_ZONE_EMPTY);
    }
  }

  /** The header is set by the gateway from the JWT; absence means no active organization. */
  private UUID requireOrganization(String organizationId) {
    if (organizationId == null) {
      throw new SeatMapException(ErrorCode.CATALOG_ORGANIZATION_REQUIRED);
    }
    try {
      UUID id = UUID.fromString(organizationId);
      if (!id.toString().equalsIgnoreCase(organizationId)) {
        throw new IllegalArgumentException("Non-canonical UUID");
      }
      return id;
    } catch (IllegalArgumentException exception) {
      throw new SeatMapException(ErrorCode.CATALOG_ORGANIZATION_ID_INVALID);
    }
  }

  private ObjectId parseId(String value, ErrorCode errorCode) {
    if (value == null || !ObjectId.isValid(value)) {
      throw new SeatMapException(errorCode);
    }
    return new ObjectId(value);
  }

  private UUID parseEventId(String value) {
    try {
      UUID id = UUID.fromString(value);
      if (!id.toString().equalsIgnoreCase(value)) throw new IllegalArgumentException();
      return id;
    } catch (IllegalArgumentException exception) {
      throw new SeatMapException(ErrorCode.CATALOG_EVENT_ID_INVALID);
    }
  }
}
