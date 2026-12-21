package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.config.OrderProperties;
import com.tickeasy.booking.model.dto.catalog.EventApprovedPayload;
import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.CatalogEventSession;
import com.tickeasy.booking.model.entity.CatalogSessionSeat;
import com.tickeasy.booking.model.entity.CatalogTicketType;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.value.GroupDiscountSnapshot;
import com.tickeasy.booking.model.value.PriceTierSnapshot;
import com.tickeasy.booking.model.value.RefundPolicySnapshot;
import com.tickeasy.booking.model.value.ZoneSnapshot;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.CatalogEventSessionRepository;
import com.tickeasy.booking.repository.CatalogSessionSeatRepository;
import com.tickeasy.booking.repository.CatalogTicketTypeRepository;
import com.tickeasy.booking.repository.EventWaitingRoomRedisRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderItemRepository.TakenStock;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository.HeldSeat;
import com.tickeasy.booking.service.EventReadModelService;
import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class EventReadModelServiceImpl implements EventReadModelService {

  private final CatalogEventRepository eventRepository;
  private final CatalogTicketTypeRepository ticketTypeRepository;
  private final CatalogEventSessionRepository sessionRepository;
  private final CatalogSessionSeatRepository seatRepository;
  private final SessionInventoryRedisRepository inventoryRepository;
  private final EventWaitingRoomRedisRepository waitingRoomRepository;
  private final OrderItemRepository orderItemRepository;
  private final OrderProperties orderProperties;

  /** Statuses whose orders take stock; an order paid then cancelled takes it too. */
  private static final List<Order.Status> STOCK_TAKING_STATUSES =
      List.of(Order.Status.PENDING_PAYMENT, Order.Status.PAID, Order.Status.CANCELLATION_PENDING);

  /** Sellable seats of a session before and after applying a snapshot. */
  private record SeatChange(int previousSellableCount, List<String> sellableSeatIds) {}

  @Override
  @Transactional
  public void applyEventApproved(EventApprovedPayload payload) {
    UUID eventId = UUID.fromString(payload.catalogEventId());
    CatalogEvent event = eventRepository.findById(eventId).orElse(null);
    if (event != null && event.getCatalogRevision() > payload.revision()) {
      log.warn(
          "Ignored EVENT_APPROVED of event {} at revision {}; read model is at revision {}",
          eventId,
          payload.revision(),
          event.getCatalogRevision());
      return;
    }
    if (event == null) {
      event = CatalogEvent.builder().id(eventId).build();
    }
    applyEventFields(event, payload);
    eventRepository.save(event);

    // Quantities before this snapshot, so existing Redis counters only shift by the change.
    Map<UUID, Integer> previousGaQuantities = new HashMap<>();
    List<CatalogTicketType> previousTicketTypes = ticketTypeRepository.findByEventId(eventId);
    for (CatalogTicketType ticketType : previousTicketTypes) {
      if (ticketType.getSeatType() == SeatType.GA) {
        previousGaQuantities.put(ticketType.getId(), ticketType.getTotalQuantity());
      }
    }
    saveTicketTypes(eventId, payload.ticketTypes(), previousTicketTypes);

    Map<UUID, Integer> gaQuantities = new LinkedHashMap<>();
    for (EventApprovedPayload.TicketType ticketType : payload.ticketTypes()) {
      if (ticketType.seatType() == SeatType.GA) {
        gaQuantities.put(UUID.fromString(ticketType.ticketTypeId()), ticketType.totalQuantity());
      }
    }
    Map<String, UUID> numberedTicketTypeByZone = numberedTicketTypeByZone(payload.ticketTypes());

    Map<UUID, CatalogEventSession> previousSessions = new HashMap<>();
    for (CatalogEventSession session : sessionRepository.findByEventId(eventId)) {
      previousSessions.put(session.getId(), session);
    }
    for (EventApprovedPayload.Session session : payload.sessions()) {
      UUID sessionId = UUID.fromString(session.sessionId());
      CatalogEventSession previous = previousSessions.remove(sessionId);
      saveSession(eventId, sessionId, session, previous);
      SeatChange seats = saveSeats(sessionId, session, numberedTicketTypeByZone);
      if (session.status() != EventSessionStatus.SCHEDULED) {
        continue;
      }
      Map<UUID, Integer> previousSessionGa = previous == null ? Map.of() : previousGaQuantities;
      initInventory(sessionId.toString(), previousSessionGa, gaQuantities, seats);
    }
    // The snapshot is complete, so sessions it no longer lists are gone from Catalog.
    sessionRepository.deleteAll(previousSessions.values());
    publishWaitingRoom(payload);
    waitingRoomRepository.delete(previousSessions.keySet().stream().map(UUID::toString).toList());

    log.info(
        "Applied EVENT_APPROVED of event {} at revision {}: {} ticket types, {} sessions",
        eventId,
        payload.revision(),
        payload.ticketTypes().size(),
        payload.sessions().size());
  }

  @Override
  public int rebuildMissingStock() {
    Instant now = Instant.now();
    List<CatalogEventSession> sessions =
        sessionRepository.findByStatusAndEndsAtAfter(EventSessionStatus.SCHEDULED, now);
    List<String> totals =
        inventoryRepository.findTotalInventory(
            sessions.stream().map(session -> session.getId().toString()).toList());
    int rebuilt = 0;
    for (int i = 0; i < sessions.size(); i++) {
      if (totals.get(i) == null && rebuildStock(sessions.get(i), now)) {
        rebuilt++;
      }
    }
    return rebuilt;
  }

  @Override
  public void ensureStock(UUID sessionId) {
    if (inventoryRepository.findTotalInventory(List.of(sessionId.toString())).get(0) != null) {
      return;
    }
    Instant now = Instant.now();
    sessionRepository
        .findById(sessionId)
        .filter(session -> session.getStatus() == EventSessionStatus.SCHEDULED)
        .filter(session -> session.getEndsAt().isAfter(now))
        .ifPresent(session -> rebuildStock(session, now));
  }

  private boolean rebuildStock(CatalogEventSession session, Instant now) {
    UUID sessionId = session.getId();
    Map<UUID, Long> gaLeft = new LinkedHashMap<>();
    for (CatalogTicketType ticketType : ticketTypeRepository.findByEventId(session.getEventId())) {
      if (ticketType.getSeatType() == SeatType.GA) {
        gaLeft.put(ticketType.getId(), (long) ticketType.getTotalQuantity());
      }
    }
    Set<String> soldSeatIds = new HashSet<>();
    Set<String> unpaidSeatIds = new HashSet<>();
    Map<String, HeldSeat> heldSeats = new HashMap<>();
    for (TakenStock taken : orderItemRepository.findTakenStock(sessionId, STOCK_TAKING_STATUSES)) {
      if (taken.getSeatId() == null) {
        gaLeft.computeIfPresent(taken.getTicketTypeId(), (id, left) -> left - taken.getQuantity());
      } else if (taken.getOrderStatus() != Order.Status.PENDING_PAYMENT) {
        soldSeatIds.add(taken.getSeatId());
      } else {
        unpaidSeatIds.add(taken.getSeatId());
        Instant lockedUntil =
            taken
                .getExpiresAt()
                .plus(orderProperties.getPaymentGrace())
                .plus(orderProperties.getHoldMargin());
        if (taken.getReservationId() != null && lockedUntil.isAfter(now)) {
          heldSeats.put(
              taken.getSeatId(),
              new HeldSeat(taken.getSeatId(), taken.getReservationId().toString(), lockedUntil));
        }
      }
    }

    long total = 0;
    Map<String, Long> gaLeftById = new LinkedHashMap<>();
    for (Map.Entry<UUID, Long> entry : gaLeft.entrySet()) {
      long left = Math.max(0L, entry.getValue());
      gaLeftById.put(entry.getKey().toString(), left);
      total += left;
    }
    List<String> availableSeatIds = new ArrayList<>();
    List<String> sold = new ArrayList<>();
    List<HeldSeat> held = new ArrayList<>();
    for (CatalogSessionSeat seat : seatRepository.findBySessionId(sessionId)) {
      String seatId = seat.getSeatId();
      if (seat.getTicketTypeId() == null) {
        continue;
      }
      if (soldSeatIds.contains(seatId)) {
        sold.add(seatId);
      } else if (heldSeats.containsKey(seatId)) {
        held.add(heldSeats.get(seatId));
      } else {
        // An unpaid order past its lock no longer blocks the seat, but its cancellation gives the
        // seat back to the total, so the total does not count it now.
        availableSeatIds.add(seatId);
        if (!unpaidSeatIds.contains(seatId)) {
          total++;
        }
      }
    }

    boolean written =
        inventoryRepository.rebuild(
            sessionId.toString(), total, gaLeftById, availableSeatIds, sold, held);
    if (written) {
      log.warn(
          "Rebuilt missing stock of session {}: {} GA ticket types, {} seats available, {} sold,"
              + " {} locked for unpaid orders",
          sessionId,
          gaLeftById.size(),
          availableSeatIds.size(),
          sold.size(),
          held.size());
    }
    return written;
  }

  private void publishWaitingRoom(EventApprovedPayload payload) {
    if (!payload.salesPolicy().waitingRoomEnabled()) {
      waitingRoomRepository.delete(
          payload.sessions().stream().map(EventApprovedPayload.Session::sessionId).toList());
      return;
    }
    for (EventApprovedPayload.Session session : payload.sessions()) {
      waitingRoomRepository.save(
          session.sessionId(),
          payload.catalogEventId(),
          payload.saleStartAt(),
          session.status() == EventSessionStatus.CANCELLED);
    }
  }

  private void applyEventFields(CatalogEvent event, EventApprovedPayload payload) {
    EventApprovedPayload.RefundPolicy refundPolicy = payload.refundPolicy();
    List<RefundPolicySnapshot.Tier> tiers = new ArrayList<>();
    for (EventApprovedPayload.RefundTier tier : refundPolicy.tiers()) {
      tiers.add(new RefundPolicySnapshot.Tier(tier.minHoursBeforeSession(), tier.refundRateBp()));
    }
    RefundPolicySnapshot refundSnapshot =
        RefundPolicySnapshot.builder()
            .type(refundPolicy.type().name())
            .version(refundPolicy.version())
            .configVersion(refundPolicy.configVersion())
            .tiers(tiers)
            .build();

    EventApprovedPayload.SalesPolicy salesPolicy = payload.salesPolicy();
    event.setOrgId(UUID.fromString(payload.orgId()));
    event.setCategoryId(payload.categoryId());
    event.setSlug(payload.slug());
    event.setNameVi(payload.name().vi());
    event.setNameEn(payload.name().en());
    event.setStatus(payload.status());
    event.setSaleStartAt(payload.saleStartAt());
    event.setSaleEndAt(payload.saleEndAt());
    event.setSalesPaused(payload.salesPaused());
    event.setFeeRateBp(payload.feeRateBp());
    event.setFeeSource(payload.feeSource());
    event.setCurrency(payload.currency());
    event.setMaxTicketsPerAccount(salesPolicy.maxTicketsPerAccount());
    event.setWaitingRoomEnabled(salesPolicy.waitingRoomEnabled());
    event.setRecipientIdentityRequired(salesPolicy.recipientIdentityRequired());
    event.setRefundPolicySnapshot(refundSnapshot);
    applyVenueFields(event, payload);
    event.setApprovedAt(payload.approvedAt());
    event.setCatalogRevision(payload.revision());
  }

  /** Venue data is optional display data; a snapshot without it clears the stored values. */
  private void applyVenueFields(CatalogEvent event, EventApprovedPayload payload) {
    EventApprovedPayload.LocalizedText venueName = payload.venueName();
    EventApprovedPayload.LocalizedText venueAddress = payload.venueAddress();
    EventApprovedPayload.LocalizedText cityName = payload.cityName();
    EventApprovedPayload.VenueLocation location = payload.venueLocation();
    event.setVenueNameVi(venueName == null ? null : venueName.vi());
    event.setVenueNameEn(venueName == null ? null : venueName.en());
    event.setVenueAddressVi(venueAddress == null ? null : venueAddress.vi());
    event.setVenueAddressEn(venueAddress == null ? null : venueAddress.en());
    event.setCityNameVi(cityName == null ? null : cityName.vi());
    event.setCityNameEn(cityName == null ? null : cityName.en());
    event.setVenueLat(location == null ? null : location.lat());
    event.setVenueLng(location == null ? null : location.lng());
  }

  private void saveTicketTypes(
      UUID eventId,
      List<EventApprovedPayload.TicketType> snapshot,
      List<CatalogTicketType> previousTicketTypes) {
    Map<UUID, CatalogTicketType> previousById = new HashMap<>();
    for (CatalogTicketType ticketType : previousTicketTypes) {
      previousById.put(ticketType.getId(), ticketType);
    }
    List<CatalogTicketType> toSave = new ArrayList<>();
    for (EventApprovedPayload.TicketType source : snapshot) {
      UUID ticketTypeId = UUID.fromString(source.ticketTypeId());
      CatalogTicketType ticketType = previousById.remove(ticketTypeId);
      if (ticketType == null) {
        ticketType = CatalogTicketType.builder().id(ticketTypeId).build();
      }
      ticketType.setEventId(eventId);
      ticketType.setNameVi(source.name().vi());
      ticketType.setNameEn(source.name().en());
      ticketType.setSeatType(source.seatType());
      ticketType.setPrice(source.price());
      ticketType.setTotalQuantity(source.totalQuantity());
      ticketType.setMaxPerOrder(source.maxPerOrder());
      ticketType.setSaleStartAt(source.saleStartAt());
      ticketType.setSaleEndAt(source.saleEndAt());
      ticketType.setZoneIds(new ArrayList<>(source.zoneIds()));
      ticketType.setPriceTiers(toPriceTiers(source.priceTiers()));
      ticketType.setGroupDiscounts(toGroupDiscounts(source.groupDiscounts()));
      toSave.add(ticketType);
    }
    ticketTypeRepository.saveAll(toSave);
    ticketTypeRepository.deleteAll(previousById.values());
  }

  private List<PriceTierSnapshot> toPriceTiers(List<EventApprovedPayload.PriceTier> tiers) {
    List<PriceTierSnapshot> result = new ArrayList<>();
    for (EventApprovedPayload.PriceTier tier : tiers) {
      result.add(
          new PriceTierSnapshot(
              tier.priceTierId(),
              tier.type(),
              tier.price(),
              tier.startsAt(),
              tier.endsAt(),
              tier.quantity()));
    }
    return result;
  }

  private List<GroupDiscountSnapshot> toGroupDiscounts(
      List<EventApprovedPayload.GroupDiscount> discounts) {
    List<GroupDiscountSnapshot> result = new ArrayList<>();
    for (EventApprovedPayload.GroupDiscount discount : discounts) {
      result.add(
          new GroupDiscountSnapshot(
              discount.groupDiscountId(),
              discount.minQuantity(),
              discount.discountType(),
              discount.discountRateBp(),
              discount.discountAmount()));
    }
    return result;
  }

  /** A zone sold by several NUMBERED ticket types keeps the first one listed. */
  private Map<String, UUID> numberedTicketTypeByZone(
      List<EventApprovedPayload.TicketType> ticketTypes) {
    Map<String, UUID> result = new HashMap<>();
    for (EventApprovedPayload.TicketType ticketType : ticketTypes) {
      if (ticketType.seatType() != SeatType.NUMBERED) {
        continue;
      }
      UUID ticketTypeId = UUID.fromString(ticketType.ticketTypeId());
      for (String zoneId : ticketType.zoneIds()) {
        UUID kept = result.putIfAbsent(zoneId, ticketTypeId);
        if (kept != null && !kept.equals(ticketTypeId)) {
          log.warn(
              "Zone {} is sold by ticket types {} and {}; seats keep {}",
              zoneId,
              kept,
              ticketTypeId,
              kept);
        }
      }
    }
    return result;
  }

  private void saveSession(
      UUID eventId,
      UUID sessionId,
      EventApprovedPayload.Session source,
      CatalogEventSession previous) {
    CatalogEventSession session = previous;
    if (session == null) {
      session = CatalogEventSession.builder().id(sessionId).build();
    }
    session.setEventId(eventId);
    session.setSessionNo(source.sessionNo());
    session.setStartsAt(source.startsAt());
    session.setEndsAt(source.endsAt());
    session.setCheckinOpensAt(source.checkinOpensAt());
    session.setCheckinClosesAt(source.checkinClosesAt());
    session.setStatus(source.status());
    session.setSeatMapId(source.seatMapId());
    List<ZoneSnapshot> zones = new ArrayList<>();
    for (EventApprovedPayload.Zone zone : source.zones()) {
      zones.add(
          new ZoneSnapshot(zone.zoneId(), zone.name(), zone.color(), zone.type(), zone.capacity()));
    }
    session.setZones(zones);
    sessionRepository.save(session);
  }

  private SeatChange saveSeats(
      UUID sessionId,
      EventApprovedPayload.Session session,
      Map<String, UUID> numberedTicketTypeByZone) {
    Map<String, CatalogSessionSeat> previousBySeatId = new HashMap<>();
    int previousSellableCount = 0;
    for (CatalogSessionSeat seat : seatRepository.findBySessionId(sessionId)) {
      previousBySeatId.put(seat.getSeatId(), seat);
      if (seat.getTicketTypeId() != null) {
        previousSellableCount++;
      }
    }

    List<CatalogSessionSeat> toSave = new ArrayList<>();
    List<String> sellableSeatIds = new ArrayList<>();
    for (EventApprovedPayload.Seat source : session.seats()) {
      CatalogSessionSeat seat = previousBySeatId.remove(source.seatId());
      if (seat == null) {
        seat = CatalogSessionSeat.builder().sessionId(sessionId).build();
      }
      UUID ticketTypeId = numberedTicketTypeByZone.get(source.zoneId());
      seat.setSeatId(source.seatId());
      seat.setZoneId(source.zoneId());
      seat.setTicketTypeId(ticketTypeId);
      seat.setRowLabel(source.row());
      seat.setColNumber(source.col());
      seat.setLabel(source.label());
      seat.setX(source.x());
      seat.setY(source.y());
      toSave.add(seat);
      if (ticketTypeId != null) {
        sellableSeatIds.add(source.seatId());
      }
    }
    seatRepository.saveAll(toSave);
    seatRepository.deleteAll(previousBySeatId.values());
    return new SeatChange(previousSellableCount, sellableSeatIds);
  }

  /**
   * Runs last in the transaction so a database failure never leaves Redis changed. A redelivery is
   * already filtered by the inbox, and a first initialization is idempotent.
   */
  private void initInventory(
      String sessionId,
      Map<UUID, Integer> previousGaQuantities,
      Map<UUID, Integer> gaQuantities,
      SeatChange seats) {
    long total = seats.sellableSeatIds().size();
    // Includes ticket types removed by this snapshot, so the total drops by their stock.
    long previousTotal = seats.previousSellableCount();
    for (int previousQuantity : previousGaQuantities.values()) {
      previousTotal += previousQuantity;
    }
    for (Map.Entry<UUID, Integer> entry : gaQuantities.entrySet()) {
      int quantity = entry.getValue();
      int previousQuantity = previousGaQuantities.getOrDefault(entry.getKey(), 0);
      inventoryRepository.initOrAdjustGaInventory(
          sessionId, entry.getKey().toString(), quantity, quantity - previousQuantity);
      total += quantity;
    }
    long addedSeats = inventoryRepository.addAvailableSeats(sessionId, seats.sellableSeatIds());
    long remaining =
        inventoryRepository.initOrAdjustTotalInventory(sessionId, total, total - previousTotal);
    log.info(
        "Initialized stock of session {}: {} GA ticket types, {} new seats, {} tickets left",
        sessionId,
        gaQuantities.size(),
        addedSeats,
        remaining);
  }
}
