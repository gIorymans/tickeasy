package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.SeatMapException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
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
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import com.tickeasy.catalog.service.SeatMapService;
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
  private final EventRepository eventRepository;
  private final EventSessionRepository eventSessionRepository;
  private final SeatMapRepository seatMapRepository;
  private final SeatRepository seatRepository;
  private final SeatMapMapper mapper;
  private final OrganizationAccessGuard guard;

  @Override
  public List<SeatMapResponse> list(UUID organizationId) {
    List<UUID> eventIds =
        eventRepository.findByOrgIdAndDeletedAtIsNull(organizationId).stream()
            .map(Event::getId)
            .toList();
    if (eventIds.isEmpty()) {
      return List.of();
    }

    List<SeatMap> maps = seatMapRepository.findByEventIdInOrderByCreatedAtDesc(eventIds);
    Map<ObjectId, List<Seat>> seatsByMap = seatsByMap(maps);
    return maps.stream().map(map -> mapper.toResponse(map, seatsByMap.get(map.getId()))).toList();
  }

  @Override
  @Transactional("catalogTransactionManager")
  public SeatMapResponse create(UUID organizationId, CreateSeatMapRequest request) {
    Event event = getOwnedEvent(organizationId, UUID.fromString(request.getEventId()));
    validateStructure(request.getZones(), request.getSeats());

    SeatMap saved = seatMapRepository.save(mapper.toEntity(event.getId(), request));
    List<Seat> seats = mapper.toSeats(saved.getId(), request.getSeats());
    if (!seats.isEmpty()) {
      seatRepository.saveAll(seats);
    }
    return mapper.toResponse(saved, seats);
  }

  @Override
  public SeatMapResponse get(UUID organizationId, String seatMapId) {
    SeatMap map = getOwnedMap(organizationId, new ObjectId(seatMapId));
    return mapper.toResponse(map, seatRepository.findBySeatMapId(map.getId()));
  }

  @Override
  @Transactional("catalogTransactionManager")
  public SeatMapResponse update(
      UUID organizationId, String seatMapId, UpdateSeatMapRequest request) {
    SeatMap map = getOwnedMap(organizationId, new ObjectId(seatMapId));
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

  @Override
  @Transactional("catalogTransactionManager")
  public void delete(UUID organizationId, String seatMapId) {
    SeatMap map = getOwnedMap(organizationId, new ObjectId(seatMapId));
    ensureEditable(map);
    if (eventSessionRepository.existsBySeatMapId(map.getId())) {
      throw new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_IN_USE);
    }
    seatRepository.deleteBySeatMapId(map.getId());
    seatMapRepository.delete(map);
  }

  @Override
  public SeatMapResponse duplicate(
      UUID organizationId, UUID actorId, String seatMapId, DuplicateSeatMapRequest request) {
    SeatMap source = getOwnedMap(organizationId, new ObjectId(seatMapId));
    Access access = guard.requireMember(organizationId, actorId);
    guard.requireEventAccess(access, source.getEventId(), true);

    SeatMap copy = mapper.copyOf(source, request.getName());
    List<Seat> seats = mapper.copySeats(seatRepository.findBySeatMapId(source.getId()), copy);
    // Insert the parent last so a failed seat insertion never exposes a partial template.
    try {
      if (!seats.isEmpty()) seatRepository.insert(seats);
      getOwnedEvent(organizationId, source.getEventId());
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
    return eventRepository
        .findByIdAndOrgIdAndDeletedAtIsNull(eventId, organizationId)
        .orElseThrow(() -> new SeatMapException(ErrorCode.CATALOG_EVENT_NOT_FOUND));
  }

  private SeatMap getOwnedMap(UUID organizationId, ObjectId seatMapId) {
    SeatMap map =
        seatMapRepository
            .findById(seatMapId)
            .orElseThrow(() -> new SeatMapException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND));
    // Missing and foreign-owned maps must expose the same error code.
    eventRepository
        .findByIdAndOrgIdAndDeletedAtIsNull(map.getEventId(), organizationId)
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

  /**
   * Checks the rules that span several zones or seats; single-field rules are Bean Validation
   * constraints on the request DTOs.
   */
  private void validateStructure(List<ZoneRequest> zones, List<SeatRequest> seats) {
    Map<String, ZoneRequest> zonesById = new HashMap<>();
    for (ZoneRequest zone : zones) {
      if (zonesById.put(zone.getId(), zone) != null) {
        throw new SeatMapException(ErrorCode.CATALOG_ZONE_ID_DUPLICATED);
      }
      boolean seated = isSeated(zone);
      if (seated && zone.getCapacity() != null) {
        throw new SeatMapException(ErrorCode.CATALOG_SEATED_CAPACITY_NOT_ALLOWED);
      }
      if (!seated && zone.getCapacity() != null && zone.getCapacity() < 1) {
        throw new SeatMapException(ErrorCode.CATALOG_GA_CAPACITY_INVALID);
      }
    }

    Set<String> positions = new HashSet<>();
    Set<String> labels = new HashSet<>();
    Set<String> seatZoneIds = new HashSet<>();
    for (SeatRequest seat : seats == null ? List.<SeatRequest>of() : seats) {
      ZoneRequest zone = zonesById.get(seat.getZoneId());
      if (zone == null || !isSeated(zone)) {
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_ZONE_INVALID);
      }
      seatZoneIds.add(seat.getZoneId());
      if (!positions.add(seat.getZoneId() + "|" + seat.getRow().trim() + "|" + seat.getCol())) {
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_POSITION_DUPLICATED);
      }
      if (!labels.add(seat.getLabel().trim())) {
        throw new SeatMapException(ErrorCode.CATALOG_SEAT_LABEL_DUPLICATED);
      }
    }
    boolean everySeatedZoneHasSeats =
        zonesById.values().stream()
            .filter(this::isSeated)
            .allMatch(zone -> seatZoneIds.contains(zone.getId()));
    if (!everySeatedZoneHasSeats) {
      throw new SeatMapException(ErrorCode.CATALOG_SEATED_ZONE_EMPTY);
    }
  }

  private boolean isSeated(ZoneRequest zone) {
    return SeatMap.Zone.Type.SEATED.name().equals(zone.getType());
  }
}
