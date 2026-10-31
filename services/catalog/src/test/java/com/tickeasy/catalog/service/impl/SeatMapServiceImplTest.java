package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.exception.SeatMapException;
import com.tickeasy.catalog.model.dto.seatmap.CreateSeatMapRequest;
import com.tickeasy.catalog.model.dto.seatmap.SeatMapResponse;
import com.tickeasy.catalog.model.dto.seatmap.SeatRequest;
import com.tickeasy.catalog.model.dto.seatmap.ZoneRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.model.mapper.SeatMapMapper;
import com.tickeasy.catalog.repository.EventRepository;
import com.tickeasy.catalog.repository.EventSessionRepository;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.repository.SeatRepository;
import com.tickeasy.catalog.security.OrganizationAccessGuard;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;

class SeatMapServiceImplTest {
  private static final UUID ORG = UUID.randomUUID();

  private final EventRepository events = mock(EventRepository.class);
  private final EventSessionRepository sessions = mock(EventSessionRepository.class);
  private final SeatMapRepository maps = mock(SeatMapRepository.class);
  private final SeatRepository seats = mock(SeatRepository.class);
  private final SeatMapServiceImpl service =
      new SeatMapServiceImpl(
          events, sessions, maps, seats, new SeatMapMapper(), mock(OrganizationAccessGuard.class));

  @Test
  void createsTemplateOwnedByOrganizationWithoutEvent() {
    stubSaves();
    CreateSeatMapRequest request =
        request(seat("Z1", "A", 1, "A1", 48, 128), seat("Z2", "A", 1, "B1", 48, 200));

    SeatMapResponse created = service.create(ORG, request);

    assertThat(created.getEventId()).isNull();
    assertThat(created.getSeats().get(0).getX()).isEqualTo(48);
  }

  @Test
  void allowsSameLabelInDifferentZonesButNotInOneZone() {
    stubSaves();

    assertThat(
            service
                .create(
                    ORG, request(seat("Z1", "A", 1, "A1", 0, 0), seat("Z2", "A", 1, "A1", 0, 0)))
                .getSeats())
        .hasSize(2);
    assertThatThrownBy(
            () ->
                service.create(
                    ORG,
                    request(
                        seat("Z1", "A", 1, "A1", 0, 0),
                        seat("Z1", "A", 2, "A1", 0, 0),
                        seat("Z2", "A", 1, "A1", 0, 0))))
        .isInstanceOf(SeatMapException.class);
  }

  @Test
  void listsTemplatesWithUsageAndHidesSessionSnapshots() {
    UUID eventId = UUID.randomUUID();
    SeatMap used = map(ORG, eventId, false);
    SeatMap unowned = map(ORG, null, false);
    SeatMap flagged = map(null, eventId, true);
    SeatMap legacySnapshot = map(null, eventId, false);
    Event event = Event.builder().id(eventId).seatMapTemplateId(used.getId()).build();
    EventSession session = EventSession.builder().seatMapId(legacySnapshot.getId()).build();
    when(events.findByOrgIdAndDeletedAtIsNull(ORG)).thenReturn(List.of(event));
    when(sessions.findByEventIdIn(List.of(eventId))).thenReturn(List.of(session));
    when(maps.findByOrgIdOrEventIdInOrderByCreatedAtDesc(ORG, List.of(eventId)))
        .thenReturn(List.of(used, unowned, flagged, legacySnapshot));
    when(seats.findBySeatMapIdIn(any())).thenReturn(List.of());

    List<SeatMapResponse> listed = service.list(ORG);

    assertThat(listed)
        .extracting(SeatMapResponse::getId)
        .containsExactly(used.getId().toHexString(), unowned.getId().toHexString());
    assertThat(listed.get(0).getUsedByEventCount()).isEqualTo(1);
    assertThat(listed.get(1).getUsedByEventCount()).isZero();
  }

  @Test
  void hidesTemplateOfAnotherOrganization() {
    SeatMap foreign = map(UUID.randomUUID(), null, false);
    when(maps.findById(foreign.getId())).thenReturn(Optional.of(foreign));

    assertThatThrownBy(() -> service.get(ORG, foreign.getId().toHexString()))
        .isInstanceOf(SeatMapException.class);
  }

  /** Mongo fills generated ids into the saved instances; the service relies on that. */
  private void stubSaves() {
    when(maps.save(any()))
        .thenAnswer(
            call -> {
              SeatMap map = call.getArgument(0);
              map.setId(new ObjectId());
              return map;
            });
    when(seats.saveAll(any()))
        .thenAnswer(
            call -> {
              List<Seat> saved = call.getArgument(0);
              saved.forEach(seat -> seat.setId(new ObjectId()));
              return saved;
            });
  }

  private static SeatMap map(UUID orgId, UUID eventId, boolean snapshot) {
    return SeatMap.builder()
        .id(new ObjectId())
        .orgId(orgId)
        .eventId(eventId)
        .snapshot(snapshot)
        .name("Map")
        .zones(List.of())
        .build();
  }

  private static CreateSeatMapRequest request(SeatRequest... seatRequests) {
    CreateSeatMapRequest request = new CreateSeatMapRequest();
    request.setName("Map");
    request.setZones(List.of(zone("Z1"), zone("Z2")));
    request.setSeats(List.of(seatRequests));
    return request;
  }

  private static ZoneRequest zone(String id) {
    ZoneRequest zone = new ZoneRequest();
    zone.setId(id);
    zone.setName(id);
    zone.setColor("#7A3FC4");
    zone.setType("SEATED");
    return zone;
  }

  private static SeatRequest seat(String zoneId, String row, int col, String label, int x, int y) {
    SeatRequest seat = new SeatRequest();
    seat.setZoneId(zoneId);
    seat.setRow(row);
    seat.setCol(col);
    seat.setLabel(label);
    seat.setX(x);
    seat.setY(y);
    return seat;
  }
}
