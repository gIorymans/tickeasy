package com.tickeasy.booking.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.reservation.ApplyVoucherRequest;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.ReservationResponse;
import com.tickeasy.booking.model.dto.reservation.UpdateRecipientRequest;
import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.value.ReservationSnapshot;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.CheckoutWrite;
import com.tickeasy.booking.repository.ReservationRedisRepository.StoredReservation;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.repository.VoucherUsageRepository;
import com.tickeasy.booking.service.CheckoutService;
import com.tickeasy.booking.service.support.CheckoutPricing;
import com.tickeasy.booking.service.support.SaleRules;
import com.tickeasy.booking.service.support.VoucherRules;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Slf4j
@Service
@RequiredArgsConstructor
public class CheckoutServiceImpl implements CheckoutService {

  private final ReservationRedisRepository reservationRepository;
  private final SessionBookingCache sessionCache;
  private final CatalogEventRepository eventRepository;
  private final OrderItemRepository orderItemRepository;
  private final VoucherRepository voucherRepository;
  private final VoucherUsageRepository voucherUsageRepository;
  private final ObjectMapper objectMapper;

  @Override
  public CheckoutResponse getCheckout(UUID accountId, UUID reservationId) {
    Instant now = Instant.now();
    StoredReservation stored = requireHeld(accountId, reservationId, now);
    return buildCheckout(stored, now);
  }

  @Override
  public CheckoutResponse updateRecipient(
      UUID accountId, UUID reservationId, UpdateRecipientRequest request) {
    Instant now = Instant.now();
    StoredReservation stored = requireHeld(accountId, reservationId, now);
    SessionBookingSnapshot session = requireSession(stored.sessionId());

    // An identity number the event does not ask for is not kept.
    String identityNumber = null;
    if (session.recipientIdentityRequired()) {
      if (request.identityNumber() == null) {
        throw new BusinessException(ErrorCode.BOOKING_RECIPIENT_IDENTITY_REQUIRED);
      }
      identityNumber = request.identityNumber();
    }
    // The name is optional and no service holds the buyer's name for Booking: blank stays null.
    String fullName = null;
    if (request.fullName() != null && !request.fullName().isBlank()) {
      fullName = request.fullName().trim();
    }
    CheckoutResponse.Recipient recipient =
        new CheckoutResponse.Recipient(
            fullName,
            request.email().trim().toLowerCase(Locale.ROOT),
            request.phone(),
            identityNumber);

    CheckoutWrite result =
        reservationRepository.saveRecipient(reservationId, accountId, writeJson(recipient), now);
    rejectFailedWrite(result);
    log.info("Account {} set the recipient of reservation {}", accountId, reservationId);
    return buildCheckout(requireHeld(accountId, reservationId, now), now);
  }

  @Override
  public CheckoutResponse applyVoucher(
      UUID accountId, UUID reservationId, ApplyVoucherRequest request) {
    Instant now = Instant.now();
    StoredReservation stored = requireHeld(accountId, reservationId, now);
    String code = VoucherRules.normalizeCode(request.code());
    // A draft voucher is not published yet, so buyers cannot tell it from a missing one.
    Voucher voucher =
        voucherRepository
            .findByCode(code)
            .filter(found -> found.getStatus() != VoucherStatus.DRAFT)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_VOUCHER_NOT_FOUND));

    ErrorCode blocker = voucherBlocker(voucher, stored.eventId(), now);
    if (blocker != null) {
      throw VoucherRules.blockedException(blocker, voucher);
    }
    List<CheckoutResponse.Line> lines = priceLines(stored, now);
    CheckoutPricing.VoucherDiscount discount = CheckoutPricing.voucherDiscount(voucher, lines);
    if (discount.blocker() != null) {
      throw VoucherRules.blockedException(discount.blocker(), voucher);
    }

    // Uses already consumed by paid orders; the script adds the uses held by other reservations.
    // Applying the voucher this reservation already holds skips the limits: its use is counted.
    boolean alreadyHeld = voucher.getId().equals(stored.voucherId());
    long accountUsedCount =
        voucherUsageRepository.countByVoucherIdAndAccountId(voucher.getId(), accountId);
    if (!alreadyHeld && VoucherRules.isExhausted(voucher)) {
      throw new BusinessException(ErrorCode.BOOKING_VOUCHER_EXHAUSTED);
    }
    if (!alreadyHeld && accountUsedCount >= voucher.getPerAccountLimit()) {
      throw new BusinessException(ErrorCode.BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED);
    }

    CheckoutWrite result =
        reservationRepository.applyVoucher(
            reservationId,
            accountId,
            voucher.getId(),
            voucher.getCode(),
            voucher.getMaxUsage(),
            voucher.getUsedCount(),
            voucher.getPerAccountLimit(),
            accountUsedCount,
            now);
    rejectFailedWrite(result);
    log.info(
        "Account {} applied voucher {} to reservation {}: {}",
        accountId,
        voucher.getCode(),
        reservationId,
        result);
    return buildCheckout(requireHeld(accountId, reservationId, now), now);
  }

  @Override
  public CheckoutResponse removeVoucher(UUID accountId, UUID reservationId) {
    Instant now = Instant.now();
    CheckoutWrite result = reservationRepository.removeVoucher(reservationId, accountId, now);
    rejectFailedWrite(result);
    log.info(
        "Account {} removed the voucher of reservation {}: {}", accountId, reservationId, result);
    return buildCheckout(requireHeld(accountId, reservationId, now), now);
  }

  /**
   * The reservation of the account while its hold lasts.
   *
   * @throws BusinessException {@code BOOKING_RESERVATION_NOT_FOUND}, {@code
   *     BOOKING_RESERVATION_RELEASED} or {@code BOOKING_RESERVATION_EXPIRED}
   */
  private StoredReservation requireHeld(UUID accountId, UUID reservationId, Instant now) {
    StoredReservation stored = reservationRepository.find(reservationId).orElse(null);
    // Another account's reservation is reported as missing so ids cannot be probed.
    if (stored == null || !stored.accountId().equals(accountId)) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND);
    }
    if (stored.status() == ReservationStatus.RELEASED) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_RELEASED);
    }
    // Once ordered, the recipient, voucher and prices are fixed on the order.
    if (stored.status() == ReservationStatus.ORDERED
        || stored.status() == ReservationStatus.COMPLETED) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ORDERED);
    }
    if (stored.status() != ReservationStatus.HELD || !now.isBefore(stored.expiresAt())) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_EXPIRED);
    }
    return stored;
  }

  private static void rejectFailedWrite(CheckoutWrite result) {
    switch (result) {
      case UPDATED, UNCHANGED -> {
        return;
      }
      case NOT_FOUND -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND);
      case RELEASED -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_RELEASED);
      case EXPIRED -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_EXPIRED);
      case VOUCHER_EXHAUSTED -> throw new BusinessException(ErrorCode.BOOKING_VOUCHER_EXHAUSTED);
      case VOUCHER_ACCOUNT_LIMIT ->
          throw new BusinessException(ErrorCode.BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED);
      default -> throw new IllegalStateException("Unknown checkout write result " + result);
    }
  }

  private SessionBookingSnapshot requireSession(String sessionId) {
    return sessionCache
        .findSession(sessionId)
        .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_SESSION_NOT_FOUND));
  }

  private List<CheckoutResponse.Line> priceLines(StoredReservation stored, Instant now) {
    SessionBookingSnapshot session = requireSession(stored.sessionId());
    return priceLines(stored, readSnapshot(stored), session, now);
  }

  private List<CheckoutResponse.Line> priceLines(
      StoredReservation stored,
      ReservationSnapshot snapshot,
      SessionBookingSnapshot session,
      Instant now) {
    Set<String> heldTypeIds = new HashSet<>();
    for (ReservationResponse.Seat seat : snapshot.seats()) {
      heldTypeIds.add(seat.ticketTypeId());
    }
    for (ReservationResponse.GaItem item : snapshot.gaItems()) {
      heldTypeIds.add(item.ticketTypeId());
    }

    Map<String, SessionBookingSnapshot.TicketType> ticketTypes = new HashMap<>();
    Map<String, Long> soldByTicketType = new HashMap<>();
    for (SessionBookingSnapshot.TicketType ticketType : session.ticketTypes()) {
      ticketTypes.put(ticketType.id(), ticketType);
      if (!heldTypeIds.contains(ticketType.id()) || !CheckoutPricing.hasQuantityTier(ticketType)) {
        continue;
      }
      long sold =
          orderItemRepository.sumSessionTicketTypeQuantity(
              UUID.fromString(stored.sessionId()),
              UUID.fromString(ticketType.id()),
              SaleRules.LIMITED_ORDER_STATUSES,
              OrderItem.Status.CANCELLED);
      soldByTicketType.put(ticketType.id(), sold);
    }
    return CheckoutPricing.priceLines(snapshot, ticketTypes, soldByTicketType, now);
  }

  /**
   * Why a voucher cannot be used for the event now, before looking at the tickets.
   *
   * @return the error code, or null when the voucher is usable
   */
  private ErrorCode voucherBlocker(Voucher voucher, UUID eventId, Instant now) {
    if (voucher.getStatus() == VoucherStatus.DRAFT) {
      return ErrorCode.BOOKING_VOUCHER_NOT_FOUND;
    }
    if (voucher.getStatus() == VoucherStatus.PAUSED) {
      return ErrorCode.BOOKING_VOUCHER_PAUSED;
    }
    if (voucher.getValidFrom() != null && now.isBefore(voucher.getValidFrom())) {
      return ErrorCode.BOOKING_VOUCHER_NOT_STARTED;
    }
    if (VoucherRules.isExpired(voucher, now)) {
      return ErrorCode.BOOKING_VOUCHER_EXPIRED;
    }
    if (!appliesToEvent(voucher, eventId)) {
      return ErrorCode.BOOKING_VOUCHER_EVENT_NOT_APPLICABLE;
    }
    return null;
  }

  /**
   * Organizer vouchers belong to one event; platform vouchers target every event, some events or
   * the events of some categories (discount-promotion-business 2.2).
   */
  private boolean appliesToEvent(Voucher voucher, UUID eventId) {
    if (voucher.getSponsorType() == Voucher.SponsorType.ORGANIZER) {
      return eventId.equals(voucher.getEventId());
    }
    if (voucher.getTargetType() == Voucher.TargetType.ALL) {
      return true;
    }
    if (voucher.getTargetType() == Voucher.TargetType.EVENT) {
      return voucher.getTargetIds().contains(eventId.toString());
    }
    String categoryId =
        eventRepository.findById(eventId).map(CatalogEvent::getCategoryId).orElse(null);
    return categoryId != null
        && voucher.getTargetIds().contains(categoryId.toLowerCase(Locale.ROOT));
  }

  private CheckoutResponse buildCheckout(StoredReservation stored, Instant now) {
    SessionBookingSnapshot session = requireSession(stored.sessionId());
    ReservationSnapshot snapshot = readSnapshot(stored);
    List<CheckoutResponse.Line> lines = priceLines(stored, snapshot, session, now);

    long subtotal = 0;
    long groupDiscount = 0;
    for (CheckoutResponse.Line line : lines) {
      subtotal += line.subtotalAmount();
      groupDiscount += line.groupDiscountAmount();
    }
    CheckoutResponse.AppliedVoucher voucher = appliedVoucher(stored, lines, now);
    long voucherDiscount = voucher == null ? 0 : voucher.discountAmount();
    long total = Math.max(0L, subtotal - groupDiscount - voucherDiscount);

    CheckoutResponse.Recipient recipient = null;
    if (stored.recipient() != null) {
      recipient = readJson(stored.recipient(), CheckoutResponse.Recipient.class, stored.id());
    }
    long remainingSeconds = Duration.between(now, stored.expiresAt()).toSeconds();
    return new CheckoutResponse(
        stored.id(),
        stored.eventId(),
        session.slug(),
        stored.sessionId(),
        stored.status(),
        stored.expiresAt(),
        Math.max(0L, remainingSeconds),
        snapshot.currency(),
        new LocalizedText(session.nameVi(), session.nameEn()),
        venueName(session),
        session.sessionNo(),
        session.startsAt(),
        session.recipientIdentityRequired(),
        lines,
        recipient,
        voucher,
        subtotal,
        groupDiscount,
        voucherDiscount,
        total);
  }

  /**
   * The held voucher priced on the current lines. A voucher that stopped applying keeps its held
   * use but gives no discount, so the buyer sees why before creating the order.
   */
  private CheckoutResponse.AppliedVoucher appliedVoucher(
      StoredReservation stored, List<CheckoutResponse.Line> lines, Instant now) {
    if (stored.voucherId() == null) {
      return null;
    }
    Voucher voucher = voucherRepository.findById(stored.voucherId()).orElse(null);
    if (voucher == null) {
      return new CheckoutResponse.AppliedVoucher(
          stored.voucherCode(),
          null,
          null,
          0,
          null,
          false,
          ErrorCode.BOOKING_VOUCHER_NOT_FOUND.getCode(),
          0);
    }
    ErrorCode blocker = voucherBlocker(voucher, stored.eventId(), now);
    long discountAmount = 0;
    if (blocker == null) {
      CheckoutPricing.VoucherDiscount discount = CheckoutPricing.voucherDiscount(voucher, lines);
      blocker = discount.blocker();
      discountAmount = discount.discountAmount();
    }
    String unavailableCode = blocker == null ? null : blocker.getCode();
    return new CheckoutResponse.AppliedVoucher(
        voucher.getCode(),
        voucher.getSponsorType(),
        voucher.getDiscountType(),
        voucher.getDiscountValue(),
        voucher.getMaxDiscountAmount(),
        blocker == null,
        unavailableCode,
        discountAmount);
  }

  private static LocalizedText venueName(SessionBookingSnapshot session) {
    if (session.venueNameVi() == null) {
      return null;
    }
    return new LocalizedText(session.venueNameVi(), session.venueNameEn());
  }

  private ReservationSnapshot readSnapshot(StoredReservation stored) {
    return readJson(stored.snapshot(), ReservationSnapshot.class, stored.id());
  }

  private <T> T readJson(String json, Class<T> type, UUID reservationId) {
    try {
      return objectMapper.readValue(json, type);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException(
          "Checkout data of reservation " + reservationId + " cannot be read", exception);
    }
  }

  private String writeJson(Object value) {
    try {
      return objectMapper.writeValueAsString(value);
    } catch (JsonProcessingException exception) {
      throw new IllegalStateException("Checkout data cannot be serialized", exception);
    }
  }
}
