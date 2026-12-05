package com.tickeasy.booking.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.value.ReservationSnapshot;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.model.value.SessionSeatsSnapshot;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.GaQuantity;
import com.tickeasy.booking.repository.ReservationRedisRepository.HoldResult;
import com.tickeasy.booking.repository.ReservationRedisRepository.StoredReservation;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.service.ReservationService;
import com.tickeasy.booking.service.support.SaleRules;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatStatus;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class ReservationServiceImpl implements ReservationService {

  private final SessionBookingCache sessionCache;
  private final SessionInventoryRedisRepository inventoryRepository;
  private final ReservationRedisRepository reservationRepository;
  private final OrderItemRepository orderItemRepository;
  private final ReservationProperties properties;
  private final ObjectMapper objectMapper;

  /** A GA line resolved against the read model. */
  private record GaLine(SessionBookingSnapshot.TicketType ticketType, int quantity) {}

  /** One seat of a row, for the orphan seat rule. */
  private record RowSeat(String label, boolean selected, boolean taken) {}

  @Override
  public ReservationResponse create(UUID accountId, CreateReservationRequest request) {
    Instant now = Instant.now();
    List<String> seatIds = normalizeSeatIds(request.seatIds());
    List<CreateReservationRequest.GaItem> gaRequests =
        request.gaItems() == null ? List.of() : request.gaItems();
    if (seatIds.isEmpty() && gaRequests.isEmpty()) {
      throw new BusinessException(ErrorCode.BOOKING_ITEMS_REQUIRED);
    }

    String sessionId = request.sessionId().toLowerCase(Locale.ROOT);
    SessionBookingSnapshot session =
        sessionCache
            .findSession(sessionId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_SESSION_NOT_FOUND));
    ErrorCode blocker = SaleRules.saleBlocker(session, now);
    if (blocker != null) {
      throw new BusinessException(blocker);
    }

    Map<String, SessionBookingSnapshot.TicketType> ticketTypes = new HashMap<>();
    for (SessionBookingSnapshot.TicketType ticketType : session.ticketTypes()) {
      ticketTypes.put(ticketType.id(), ticketType);
    }
    List<SessionSeatsSnapshot.Seat> seats = resolveSeats(sessionId, seatIds);
    List<GaLine> gaLines = resolveGaLines(ticketTypes, gaRequests);
    int requested = checkTicketTypes(ticketTypes, seats, gaLines, now);

    // Checked again atomically by the hold script; this one only answers before heavier checks.
    if (reservationRepository.findActiveReservationId(session.eventId(), accountId).isPresent()) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ACTIVE);
    }
    checkAccountLimit(accountId, session, requested);
    if (!seats.isEmpty()) {
      checkOrphanSeats(sessionId, seats);
    }

    UUID reservationId = UUID.randomUUID();
    Duration holdTtl = properties.getHoldTtl();
    Instant expiresAt = now.plus(holdTtl);
    ReservationSnapshot snapshot =
        buildSnapshot(session, ticketTypes, seats, gaLines, requested, now);
    List<GaQuantity> gaQuantities = new ArrayList<>();
    for (GaLine line : gaLines) {
      gaQuantities.add(new GaQuantity(line.ticketType().id(), line.quantity()));
    }
    HoldResult result =
        reservationRepository.hold(
            reservationId,
            accountId,
            session.eventId(),
            sessionId,
            seatIds,
            gaQuantities,
            now,
            expiresAt,
            holdTtl,
            properties.getRetention(),
            writeSnapshot(snapshot));
    rejectFailedHold(result, sessionId, seats, gaLines);

    log.info(
        "Account {} holds reservation {} in session {}: {} seats, {} GA tickets until {}",
        accountId,
        reservationId,
        sessionId,
        seats.size(),
        requested - seats.size(),
        expiresAt);
    return toResponse(
        reservationId,
        session.eventId(),
        sessionId,
        ReservationStatus.HELD,
        expiresAt,
        snapshot,
        now);
  }

  @Override
  public ReservationResponse get(UUID accountId, UUID reservationId) {
    StoredReservation stored = requireOwned(accountId, reservationId);
    return toResponse(stored, Instant.now());
  }

  @Override
  public ReservationResponse release(UUID accountId, UUID reservationId) {
    Instant now = Instant.now();
    Optional<ReservationStatus> status =
        reservationRepository.release(reservationId, accountId, now, properties.getRetention());
    if (status.isEmpty()) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND);
    }
    log.info("Account {} released reservation {}: {}", accountId, reservationId, status.get());
    StoredReservation stored = requireOwned(accountId, reservationId);
    return toResponse(stored, now);
  }

  private List<String> normalizeSeatIds(List<String> requested) {
    if (requested == null) {
      return List.of();
    }
    Set<String> unique = new LinkedHashSet<>();
    for (String seatId : requested) {
      if (!unique.add(seatId.toLowerCase(Locale.ROOT))) {
        throw new BusinessException(ErrorCode.BOOKING_SEAT_DUPLICATED);
      }
    }
    return new ArrayList<>(unique);
  }

  private List<SessionSeatsSnapshot.Seat> resolveSeats(String sessionId, List<String> seatIds) {
    if (seatIds.isEmpty()) {
      return List.of();
    }
    Map<String, SessionSeatsSnapshot.Seat> sellable = new HashMap<>();
    for (SessionSeatsSnapshot.Seat seat : sessionCache.getSeats(sessionId).seats()) {
      sellable.put(seat.seatId(), seat);
    }
    List<SessionSeatsSnapshot.Seat> seats = new ArrayList<>();
    for (String seatId : seatIds) {
      SessionSeatsSnapshot.Seat seat = sellable.get(seatId);
      if (seat == null) {
        throw new BusinessException(
            ErrorCode.BOOKING_SEAT_NOT_FOUND,
            "Seat " + seatId + " does not exist in this session or is not for sale");
      }
      seats.add(seat);
    }
    return seats;
  }

  private List<GaLine> resolveGaLines(
      Map<String, SessionBookingSnapshot.TicketType> ticketTypes,
      List<CreateReservationRequest.GaItem> gaRequests) {
    Set<String> seen = new HashSet<>();
    List<GaLine> lines = new ArrayList<>();
    for (CreateReservationRequest.GaItem item : gaRequests) {
      String ticketTypeId = item.ticketTypeId().toLowerCase(Locale.ROOT);
      if (!seen.add(ticketTypeId)) {
        throw new BusinessException(ErrorCode.BOOKING_TICKET_TYPE_DUPLICATED);
      }
      SessionBookingSnapshot.TicketType ticketType = ticketTypes.get(ticketTypeId);
      if (ticketType == null) {
        throw new BusinessException(ErrorCode.BOOKING_TICKET_TYPE_NOT_FOUND);
      }
      if (ticketType.seatType() != SeatType.GA) {
        throw new BusinessException(ErrorCode.BOOKING_TICKET_TYPE_NOT_GA);
      }
      lines.add(new GaLine(ticketType, item.quantity()));
    }
    return lines;
  }

  /**
   * Checks the sale window and the per-order maximum of every ticket type in the selection.
   *
   * @return tickets requested in total
   */
  private int checkTicketTypes(
      Map<String, SessionBookingSnapshot.TicketType> ticketTypes,
      List<SessionSeatsSnapshot.Seat> seats,
      List<GaLine> gaLines,
      Instant now) {
    Map<String, Integer> quantityByType = new LinkedHashMap<>();
    for (SessionSeatsSnapshot.Seat seat : seats) {
      quantityByType.merge(seat.ticketTypeId(), 1, Integer::sum);
    }
    for (GaLine line : gaLines) {
      quantityByType.merge(line.ticketType().id(), line.quantity(), Integer::sum);
    }
    int total = 0;
    for (Map.Entry<String, Integer> entry : quantityByType.entrySet()) {
      SessionBookingSnapshot.TicketType ticketType = ticketTypes.get(entry.getKey());
      // A seat whose ticket type left the snapshot is stale cache; it is not for sale.
      if (ticketType == null) {
        throw new BusinessException(ErrorCode.BOOKING_TICKET_TYPE_NOT_FOUND);
      }
      if (!SaleRules.ticketTypeOnSale(ticketType, now)) {
        throw new BusinessException(ErrorCode.BOOKING_TICKET_TYPE_NOT_ON_SALE);
      }
      if (entry.getValue() > ticketType.maxPerOrder()) {
        throw new BusinessException(
            ErrorCode.BOOKING_MAX_PER_ORDER_EXCEEDED,
            "At most "
                + ticketType.maxPerOrder()
                + " tickets of "
                + ticketType.nameVi()
                + " per order");
      }
      total += entry.getValue();
    }
    // Every type carries the same per-hold cap, which also bounds the seats of all types together.
    int seatCap =
        seats.stream()
            .mapToInt(seat -> ticketTypes.get(seat.ticketTypeId()).maxPerOrder())
            .max()
            .orElse(0);
    if (seats.size() > seatCap) {
      throw new BusinessException(ErrorCode.BOOKING_ITEMS_TOO_MANY);
    }
    return total;
  }

  /**
   * PAID and PENDING_PAYMENT tickets come from PostgreSQL. HELD tickets are those of the one active
   * hold an account may have per event, which the caller has already ruled out.
   */
  private void checkAccountLimit(UUID accountId, SessionBookingSnapshot session, int requested) {
    int limit = SaleRules.accountLimit(session, properties.getDefaultMaxTicketsPerAccount());
    long purchased =
        orderItemRepository.sumTicketQuantity(
            accountId,
            session.eventId(),
            SaleRules.LIMITED_ORDER_STATUSES,
            OrderItem.Status.CANCELLED);
    if (purchased + requested > limit) {
      Map<String, Object> detail = new LinkedHashMap<>();
      detail.put("maxTicketsPerAccount", limit);
      detail.put("purchasedTicketCount", purchased);
      throw new BusinessException(
          ErrorCode.BOOKING_TICKET_LIMIT_EXCEEDED,
          "At most "
              + limit
              + " tickets per account for this event; "
              + purchased
              + " already paid or pending, "
              + requested
              + " requested",
          List.of(detail));
    }
  }

  /**
   * Rejects a selection that leaves one empty seat between taken seats or between a taken seat and
   * the end of the row (booking-reservation-business 2.1), when one of its neighbours is a selected
   * seat. A gap in column numbers counts as an aisle. Seats without row or column are not checked.
   * Seat states are read without a lock, so a hold racing this check may still leave a single seat;
   * the rule is a guidance, the hold script is what prevents double booking.
   */
  private void checkOrphanSeats(String sessionId, List<SessionSeatsSnapshot.Seat> selected) {
    Set<String> selectedIds = new HashSet<>();
    Set<String> rowKeys = new HashSet<>();
    for (SessionSeatsSnapshot.Seat seat : selected) {
      selectedIds.add(seat.seatId());
      if (seat.rowLabel() != null && seat.colNumber() != null) {
        rowKeys.add(rowKey(seat));
      }
    }
    if (rowKeys.isEmpty()) {
      return;
    }

    List<SessionSeatsSnapshot.Seat> rowSeats = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : sessionCache.getSeats(sessionId).seats()) {
      if (seat.rowLabel() != null && seat.colNumber() != null && rowKeys.contains(rowKey(seat))) {
        rowSeats.add(seat);
      }
    }
    List<String> rowSeatIds = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : rowSeats) {
      rowSeatIds.add(seat.seatId());
    }
    List<String> states = inventoryRepository.findSeatStates(sessionId, rowSeatIds);
    List<String> locks = inventoryRepository.findSeatLocks(sessionId, rowSeatIds);

    Map<String, Map<Integer, RowSeat>> rows = new HashMap<>();
    for (int i = 0; i < rowSeats.size(); i++) {
      SessionSeatsSnapshot.Seat seat = rowSeats.get(i);
      boolean isSelected = selectedIds.contains(seat.seatId());
      SeatStatus status = SessionInventoryRedisRepository.seatStatus(states.get(i), locks.get(i));
      boolean taken = isSelected || status != SeatStatus.AVAILABLE;
      Map<Integer, RowSeat> row = rows.computeIfAbsent(rowKey(seat), key -> new HashMap<>());
      row.put(seat.colNumber(), new RowSeat(seat.label(), isSelected, taken));
    }

    for (Map<Integer, RowSeat> row : rows.values()) {
      for (Map.Entry<Integer, RowSeat> entry : row.entrySet()) {
        if (entry.getValue().taken()) {
          continue;
        }
        RowSeat left = row.get(entry.getKey() - 1);
        RowSeat right = row.get(entry.getKey() + 1);
        boolean enclosed = (left == null || left.taken()) && (right == null || right.taken());
        boolean besideSelection =
            (left != null && left.selected()) || (right != null && right.selected());
        if (enclosed && besideSelection) {
          throw new BusinessException(
              ErrorCode.BOOKING_ORPHAN_SEAT,
              "The selection would leave seat " + entry.getValue().label() + " empty on its own");
        }
      }
    }
  }

  private static String rowKey(SessionSeatsSnapshot.Seat seat) {
    return seat.zoneId() + "|" + seat.rowLabel();
  }

  private void rejectFailedHold(
      HoldResult result,
      String sessionId,
      List<SessionSeatsSnapshot.Seat> seats,
      List<GaLine> gaLines) {
    switch (result.outcome()) {
      case HELD -> {
        return;
      }
      case ACTIVE_RESERVATION ->
          throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ACTIVE);
      case SEAT_UNAVAILABLE -> {
        SessionSeatsSnapshot.Seat seat = seats.get(result.itemIndex());
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("seatId", seat.seatId());
        detail.put("label", seat.label());
        throw new BusinessException(
            ErrorCode.BOOKING_SEAT_UNAVAILABLE,
            "Seat " + seat.label() + " has just been held or sold",
            List.of(detail));
      }
      case SOLD_OUT -> {
        GaLine line = gaLines.get(result.itemIndex());
        long remaining = Math.max(0L, result.remaining());
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("ticketTypeId", line.ticketType().id());
        detail.put("remainingQuantity", remaining);
        throw new BusinessException(
            ErrorCode.BOOKING_TICKETS_SOLD_OUT,
            "Only " + remaining + " tickets of " + line.ticketType().nameVi() + " are left",
            List.of(detail));
      }
      case INVENTORY_MISSING -> {
        log.error("Stock of session {} is missing in Redis; holds are refused", sessionId);
        throw new BusinessException(ErrorCode.BOOKING_INVENTORY_UNAVAILABLE);
      }
      default -> throw new IllegalStateException("Unknown hold outcome " + result.outcome());
    }
  }

  private ReservationSnapshot buildSnapshot(
      SessionBookingSnapshot session,
      Map<String, SessionBookingSnapshot.TicketType> ticketTypes,
      List<SessionSeatsSnapshot.Seat> seats,
      List<GaLine> gaLines,
      int totalQuantity,
      Instant createdAt) {
    List<ReservationResponse.Seat> seatItems = new ArrayList<>();
    for (SessionSeatsSnapshot.Seat seat : seats) {
      SessionBookingSnapshot.TicketType ticketType = ticketTypes.get(seat.ticketTypeId());
      seatItems.add(
          new ReservationResponse.Seat(
              seat.seatId(),
              seat.label(),
              seat.rowLabel(),
              seat.colNumber(),
              seat.zoneId(),
              ticketType.id(),
              new LocalizedText(ticketType.nameVi(), ticketType.nameEn()),
              ticketType.price()));
    }
    List<ReservationResponse.GaItem> gaItems = new ArrayList<>();
    for (GaLine line : gaLines) {
      SessionBookingSnapshot.TicketType ticketType = line.ticketType();
      gaItems.add(
          new ReservationResponse.GaItem(
              ticketType.id(),
              new LocalizedText(ticketType.nameVi(), ticketType.nameEn()),
              line.quantity(),
              ticketType.price()));
    }
    return new ReservationSnapshot(
        createdAt, session.currency(), totalQuantity, seatItems, gaItems);
  }

  private String writeSnapshot(ReservationSnapshot snapshot) {
    try {
      return objectMapper.writeValueAsString(snapshot);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException("Reservation snapshot cannot be serialized", exception);
    }
  }

  private ReservationSnapshot readSnapshot(StoredReservation stored) {
    try {
      return objectMapper.readValue(stored.snapshot(), ReservationSnapshot.class);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException(
          "Snapshot of reservation " + stored.id() + " cannot be read", exception);
    }
  }

  private StoredReservation requireOwned(UUID accountId, UUID reservationId) {
    StoredReservation stored = reservationRepository.find(reservationId).orElse(null);
    // Another account's reservation is reported as missing so ids cannot be probed.
    if (stored == null || !stored.accountId().equals(accountId)) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND);
    }
    return stored;
  }

  private ReservationResponse toResponse(StoredReservation stored, Instant now) {
    return toResponse(
        stored.id(),
        stored.eventId(),
        stored.sessionId(),
        stored.status(),
        stored.expiresAt(),
        readSnapshot(stored),
        now);
  }

  /** A hold stays {@code HELD} in Redis after its time runs out; buyers see it as expired. */
  private static ReservationResponse toResponse(
      UUID reservationId,
      UUID eventId,
      String sessionId,
      ReservationStatus storedStatus,
      Instant expiresAt,
      ReservationSnapshot snapshot,
      Instant now) {
    ReservationStatus status = storedStatus;
    if (status == ReservationStatus.HELD && !now.isBefore(expiresAt)) {
      status = ReservationStatus.EXPIRED;
    }
    long remainingSeconds = 0;
    if (status == ReservationStatus.HELD) {
      remainingSeconds = Duration.between(now, expiresAt).toSeconds();
    }
    return new ReservationResponse(
        reservationId,
        eventId,
        sessionId,
        status,
        snapshot.createdAt(),
        expiresAt,
        remainingSeconds,
        now,
        snapshot.totalQuantity(),
        snapshot.currency(),
        snapshot.seats(),
        snapshot.gaItems());
  }
}
