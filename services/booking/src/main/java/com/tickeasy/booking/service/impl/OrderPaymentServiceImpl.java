package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.config.OrderProperties;
import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.model.dto.event.OrderAutoRefundRequestedPayload;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
import com.tickeasy.booking.model.dto.event.OrderPaidPayload;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentFailedPayload;
import com.tickeasy.booking.model.dto.payment.PaymentSucceededPayload;
import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.CatalogEventSession;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.entity.VoucherUsage;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.CatalogEventSessionRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.GaQuantity;
import com.tickeasy.booking.repository.ReservationRedisRepository.RestoreOutcome;
import com.tickeasy.booking.repository.ReservationRedisRepository.StoredReservation;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.repository.VoucherUsageRepository;
import com.tickeasy.booking.service.EventReadModelService;
import com.tickeasy.booking.service.OrderPaymentService;
import com.tickeasy.common.enums.ReservationStatus;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.event.EventEnvelope;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class OrderPaymentServiceImpl implements OrderPaymentService {

  private static final String CURRENCY_VND = "VND";
  private static final String SESSION_NAME_PREFIX = "Suất ";
  private static final String REASON_PAYMENT_FAILED = "PAYMENT_FAILED";
  private static final String REASON_PAYMENT_EXPIRED = "PAYMENT_EXPIRED";
  private static final String REFUND_REASON_LATE_PAYMENT = "LATE_PAYMENT_SEAT_UNAVAILABLE";
  private static final String REFUND_KEY_PREFIX = "late-payment:";

  private final OrderRepository orderRepository;
  private final OrderItemRepository orderItemRepository;
  private final VoucherRepository voucherRepository;
  private final VoucherUsageRepository voucherUsageRepository;
  private final CatalogEventRepository eventRepository;
  private final CatalogEventSessionRepository sessionRepository;
  private final ReservationRedisRepository reservationRepository;
  private final OrderEventProducer eventProducer;
  private final EventReadModelService eventReadModelService;
  private final ReservationProperties reservationProperties;
  private final OrderProperties orderProperties;

  @Override
  @Transactional
  public void handlePaymentSucceeded(PaymentSucceededPayload payment, EventEnvelope envelope) {
    UUID orderId = UUID.fromString(payment.orderId());
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null) {
      log.warn(
          "PAYMENT_SUCCEEDED {} is for unknown order {}; nothing to settle",
          envelope.eventId(),
          orderId);
      return;
    }
    Instant now = Instant.now();
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);

    boolean mayTakeStock =
        order.getStatus() == Order.Status.PENDING_PAYMENT
            || order.getStatus() == Order.Status.CANCELLED;
    if (mayTakeStock) {
      // Redis may be back but still empty; without stock every seat would look taken.
      eventReadModelService.ensureStock(order.getSessionId());
    }

    if (order.getStatus() == Order.Status.PENDING_PAYMENT) {
      if (sellHeldStock(order, items, now)) {
        markPaid(order, items, payment, envelope);
        return;
      }
      log.warn("Order {} was paid but its seats are no longer held", orderId);
      cancel(order, items, REASON_PAYMENT_EXPIRED, null, envelope, now);
      requestAutoRefund(order, payment, envelope, now);
      return;
    }

    if (order.getStatus() == Order.Status.CANCELLED) {
      boolean neverPaid = order.getPaidAt() == null;
      if (neverPaid && restoreStock(order, items, false) == RestoreOutcome.RESTORED) {
        log.info("Late payment of order {} took its tickets back", orderId);
        markPaid(order, items, payment, envelope);
        return;
      }
      log.info("Late payment of order {} cannot get its tickets back; refunding", orderId);
      requestAutoRefund(order, payment, envelope, now);
      return;
    }

    log.info(
        "Ignored PAYMENT_SUCCEEDED {} of transaction {}: order {} is already {}",
        envelope.eventId(),
        payment.paymentTransactionId(),
        orderId,
        order.getStatus());
  }

  @Override
  @Transactional
  public void handlePaymentFailed(
      PaymentFailedPayload payment, EventEnvelope envelope, OrderPaymentStatus paymentStatus) {
    UUID orderId = UUID.fromString(payment.orderId());
    if (paymentStatus.mayStillSucceed()) {
      log.info(
          "Order {} stays open after PAYMENT_FAILED {}: Payment reports {}",
          orderId,
          envelope.eventId(),
          paymentStatus.status());
      return;
    }
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null || order.getStatus() != Order.Status.PENDING_PAYMENT) {
      log.info(
          "Ignored PAYMENT_FAILED {}: order {} is not waiting for payment",
          envelope.eventId(),
          orderId);
      return;
    }
    String reason = REASON_PAYMENT_FAILED;
    if (OrderPaymentStatus.EXPIRED.equals(payment.status())) {
      reason = REASON_PAYMENT_EXPIRED;
    }
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
    UUID paymentTransactionId = UUID.fromString(payment.paymentTransactionId());
    cancel(order, items, reason, paymentTransactionId, envelope, Instant.now());
  }

  @Override
  @Transactional
  public void expireOrder(UUID orderId, OrderPaymentStatus paymentStatus) {
    Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
    if (order == null || order.getStatus() != Order.Status.PENDING_PAYMENT) {
      return;
    }
    Instant now = Instant.now();
    if (paymentStatus.mayStillSucceed()) {
      Instant holdUntil =
          now.plus(orderProperties.getPaymentGrace()).plus(orderProperties.getHoldMargin());
      if (order.getReservationId() != null) {
        reservationRepository.extendOrderHold(
            order.getReservationId(), now, holdUntil, reservationProperties.getRetention());
      }
      log.info(
          "Order {} is past its payment time but Payment reports {}; hold kept until {}",
          orderId,
          paymentStatus.status(),
          holdUntil);
      return;
    }
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
    cancel(order, items, REASON_PAYMENT_EXPIRED, null, null, now);
  }

  @Override
  public void releaseExpiredReservation(UUID reservationId) {
    Instant now = Instant.now();
    StoredReservation stored = reservationRepository.find(reservationId).orElse(null);
    if (stored == null) {
      reservationRepository.removeFromExpiryIndex(reservationId);
      return;
    }
    if (stored.status() == ReservationStatus.HELD) {
      Optional<ReservationStatus> released =
          reservationRepository.release(
              reservationId, stored.accountId(), now, reservationProperties.getRetention());
      log.info("Expired reservation {}: {}", reservationId, released.orElse(null));
      return;
    }
    if (stored.status() != ReservationStatus.ORDERED) {
      reservationRepository.removeFromExpiryIndex(reservationId);
      return;
    }
    if (orderRepository.findByReservationId(reservationId).isPresent()) {
      reservationRepository.removeFromExpiryIndex(reservationId);
      return;
    }
    Optional<ReservationStatus> released =
        reservationRepository.releaseOrder(
            reservationId, now, reservationProperties.getRetention(), ReservationStatus.EXPIRED);
    log.warn(
        "Released reservation {} ordered without a committed order: {}",
        reservationId,
        released.orElse(null));
  }

  private boolean sellHeldStock(Order order, List<OrderItem> items, Instant now) {
    if (order.getReservationId() == null) {
      return restoreStock(order, items, true) == RestoreOutcome.RESTORED;
    }
    Optional<ReservationStatus> status =
        reservationRepository.completeOrder(
            order.getReservationId(), now, reservationProperties.getRetention());
    if (status.isPresent() && status.get() == ReservationStatus.COMPLETED) {
      return true;
    }
    boolean stockHeld = status.isEmpty();
    return restoreStock(order, items, stockHeld) == RestoreOutcome.RESTORED;
  }

  private RestoreOutcome restoreStock(Order order, List<OrderItem> items, boolean stockHeld) {
    OrderStock stock = stockOf(items);
    return reservationRepository.restoreOrder(
        order.getId(),
        order.getReservationId(),
        order.getSessionId().toString(),
        stock.seatIds(),
        stock.gaItems(),
        stockHeld);
  }

  private record OrderStock(List<String> seatIds, List<GaQuantity> gaItems) {}

  private static OrderStock stockOf(List<OrderItem> items) {
    List<String> seatIds = new ArrayList<>();
    Map<String, Integer> gaQuantities = new LinkedHashMap<>();
    for (OrderItem item : items) {
      if (item.getSessionSeatId() != null) {
        seatIds.add(item.getSessionSeatId());
      } else {
        gaQuantities.merge(item.getTicketClassId().toString(), item.getQuantity(), Integer::sum);
      }
    }
    List<GaQuantity> gaItems = new ArrayList<>();
    for (Map.Entry<String, Integer> entry : gaQuantities.entrySet()) {
      gaItems.add(new GaQuantity(entry.getKey(), entry.getValue()));
    }
    return new OrderStock(seatIds, gaItems);
  }

  private void markPaid(
      Order order, List<OrderItem> items, PaymentSucceededPayload payment, EventEnvelope envelope) {
    UUID paymentTransactionId = UUID.fromString(payment.paymentTransactionId());
    order.setStatus(Order.Status.PAID);
    order.setPaidAt(payment.paidAt());
    order.setCancelledAt(null);
    order.setPaymentTransactionId(paymentTransactionId);
    order.setGatewayPaymentFeeAmount(payment.gatewayFeeAmount());
    order.setFeeConfigVersion(payment.feeConfigVersion());
    for (OrderItem item : items) {
      item.setStatus(OrderItem.Status.VALID);
    }
    orderRepository.save(order);
    orderItemRepository.saveAll(items);

    if (order.getVoucherId() != null) {
      voucherRepository.incrementUsedCount(order.getVoucherId());
      VoucherUsage usage =
          VoucherUsage.builder()
              .voucherId(order.getVoucherId())
              .accountId(order.getBuyerAccountId())
              .orderId(order.getId())
              .discountAmount(order.getVoucherDiscountAmount())
              .sponsorType(voucherSponsor(order))
              .usedAt(payment.paidAt())
              .build();
      voucherUsageRepository.save(usage);
    }

    OrderPaidPayload paid = buildPaidPayload(order, items, payment);
    eventProducer.publishPaid(paid, envelope.correlationId(), envelope.eventId().toString());
    log.info("Order {} paid by transaction {}", order.getId(), payment.paymentTransactionId());
  }

  private Voucher.SponsorType voucherSponsor(Order order) {
    Optional<Voucher> voucher = voucherRepository.findById(order.getVoucherId());
    if (voucher.isPresent()) {
      return voucher.get().getSponsorType();
    }
    long platformDiscount =
        order.getPlatformDiscountAmount() == null ? 0 : order.getPlatformDiscountAmount();
    return platformDiscount > 0 ? Voucher.SponsorType.PLATFORM : Voucher.SponsorType.ORGANIZER;
  }

  private void cancel(
      Order order,
      List<OrderItem> items,
      String reasonType,
      UUID paymentTransactionId,
      EventEnvelope envelope,
      Instant now) {
    order.setStatus(Order.Status.CANCELLED);
    order.setCancelledAt(now);
    for (OrderItem item : items) {
      item.setStatus(OrderItem.Status.CANCELLED);
    }
    orderRepository.save(order);
    orderItemRepository.saveAll(items);

    if (order.getReservationId() != null) {
      Optional<ReservationStatus> released =
          reservationRepository.releaseOrder(
              order.getReservationId(),
              now,
              reservationProperties.getRetention(),
              ReservationStatus.EXPIRED);
      if (released.isEmpty()) {
        OrderStock stock = stockOf(items);
        reservationRepository.releaseOrderStock(
            order.getReservationId(),
            order.getSessionId().toString(),
            stock.seatIds(),
            stock.gaItems());
        log.info(
            "Reservation {} of order {} is gone; gave its stock back from the order items",
            order.getReservationId(),
            order.getId());
      }
    }

    List<OrderCancelledPayload.Item> cancelledItems = new ArrayList<>();
    for (OrderItem item : items) {
      SeatType seatType = item.getSessionSeatId() == null ? SeatType.GA : SeatType.NUMBERED;
      cancelledItems.add(
          new OrderCancelledPayload.Item(
              item.getId(), item.getTicketClassId(), seatType, item.getSessionSeatId()));
    }
    OrderCancelledPayload payload =
        new OrderCancelledPayload(
            order.getId(),
            order.getEventId(),
            order.getOrgId(),
            order.getSessionId(),
            order.getBuyerAccountId(),
            Order.Status.CANCELLED.name(),
            Order.RefundStatus.NONE.name(),
            reasonType,
            false,
            order.getVoucherId(),
            paymentTransactionId,
            null,
            null,
            order.getPayableAmount(),
            0L,
            null,
            0L,
            null,
            null,
            null,
            null,
            CURRENCY_VND,
            now,
            cancelledItems);
    String correlationId = envelope == null ? null : envelope.correlationId();
    String causationId = envelope == null ? null : envelope.eventId().toString();
    eventProducer.publishCancelled(payload, correlationId, causationId);
    log.info("Cancelled order {}: {}", order.getId(), reasonType);
  }

  private void requestAutoRefund(
      Order order, PaymentSucceededPayload payment, EventEnvelope envelope, Instant now) {
    OrderAutoRefundRequestedPayload payload =
        new OrderAutoRefundRequestedPayload(
            order.getId(),
            order.getEventId(),
            order.getOrgId(),
            order.getSessionId(),
            order.getBuyerAccountId(),
            UUID.fromString(payment.paymentTransactionId()),
            payment.providerTransId(),
            payment.amount(),
            CURRENCY_VND,
            REFUND_REASON_LATE_PAYMENT,
            REFUND_KEY_PREFIX + payment.paymentTransactionId(),
            now);
    eventProducer.publishAutoRefundRequested(
        payload, envelope.correlationId(), envelope.eventId().toString());
  }

  private OrderPaidPayload buildPaidPayload(
      Order order, List<OrderItem> items, PaymentSucceededPayload payment) {
    CatalogEvent event = eventRepository.findById(order.getEventId()).orElse(null);
    CatalogEventSession session =
        sessionRepository
            .findById(order.getSessionId())
            .orElseThrow(
                () ->
                    new IllegalStateException(
                        "Session "
                            + order.getSessionId()
                            + " of order "
                            + order.getId()
                            + " is missing from the read model"));

    long platformFeeAmount = 0;
    int platformFeeRateBp = event == null ? 0 : event.getFeeRateBp();
    List<OrderPaidPayload.Item> paidItems = new ArrayList<>();
    for (OrderItem item : items) {
      platformFeeAmount += item.getPlatformFeeAmount();
      platformFeeRateBp = item.getPlatformFeeRateBp();
      SeatType seatType = item.getSessionSeatId() == null ? SeatType.GA : SeatType.NUMBERED;
      long discount = item.getDiscountAllocated() == null ? 0 : item.getDiscountAllocated();
      paidItems.add(
          new OrderPaidPayload.Item(
              item.getId(),
              item.getTicketClassId(),
              item.getTicketClassName(),
              seatType,
              item.getSessionSeatId(),
              item.getSeatLabel(),
              item.getQuantity(),
              item.getListPrice(),
              item.getSalePrice(),
              discount,
              item.getPaidPrice(),
              item.getPlatformFeeAmount()));
    }

    long organizerDiscount =
        order.getOrganizerDiscountAmount() == null ? 0 : order.getOrganizerDiscountAmount();
    long platformDiscount =
        order.getPlatformDiscountAmount() == null ? 0 : order.getPlatformDiscountAmount();
    OrderPaidPayload.Contact contact =
        new OrderPaidPayload.Contact(
            order.getContactName() == null ? "" : order.getContactName(),
            order.getContactEmail(),
            order.getContactPhone());
    return new OrderPaidPayload(
        order.getId(),
        order.getEventId(),
        event == null ? null : event.getNameVi(),
        order.getOrgId(),
        order.getSessionId(),
        session.getSessionNo(),
        SESSION_NAME_PREFIX + session.getSessionNo(),
        order.getSessionStartAt(),
        order.getBuyerAccountId(),
        contact,
        order.getVoucherId(),
        UUID.fromString(payment.paymentTransactionId()),
        order.getSubtotalAmount(),
        organizerDiscount,
        platformDiscount,
        platformDiscount,
        order.getPayableAmount(),
        platformFeeRateBp,
        platformFeeAmount,
        payment.gatewayFeeAmount(),
        payment.feeConfigVersion(),
        CURRENCY_VND,
        payment.paidAt(),
        paidItems);
  }
}
