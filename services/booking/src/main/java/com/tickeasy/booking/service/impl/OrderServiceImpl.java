package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.config.OrderProperties;
import com.tickeasy.booking.config.ReservationProperties;
import com.tickeasy.booking.grpc.PaymentSessionAdapter;
import com.tickeasy.booking.grpc.TicketOrderAdapter;
import com.tickeasy.booking.model.dto.booking.LocalizedText;
import com.tickeasy.booking.model.dto.order.CreateOrderRequest;
import com.tickeasy.booking.model.dto.order.CreatePaymentSessionRequest;
import com.tickeasy.booking.model.dto.order.ListOrdersRequest;
import com.tickeasy.booking.model.dto.order.OrderResponse;
import com.tickeasy.booking.model.dto.order.OrderSummaryResponse;
import com.tickeasy.booking.model.dto.order.PaymentSessionResponse;
import com.tickeasy.booking.model.dto.payment.OrderPaymentStatus;
import com.tickeasy.booking.model.dto.payment.PaymentSessionResult;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.entity.CatalogEvent;
import com.tickeasy.booking.model.entity.CatalogEventSession;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.model.value.SessionBookingSnapshot;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.CatalogEventSessionRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository.OrderHoldWrite;
import com.tickeasy.booking.repository.ReservationRedisRepository.StoredReservation;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.CheckoutService;
import com.tickeasy.booking.service.OrderService;
import com.tickeasy.booking.service.support.CheckoutPricing;
import com.tickeasy.booking.service.support.SaleRules;
import com.tickeasy.booking.service.support.VoucherRules;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
public class OrderServiceImpl implements OrderService {

  private static final long BASIS_POINTS = 10_000;
  private static final String CURRENCY_VND = "VND";
  private static final String ORDER_INFO_PREFIX = "Tickeasy order ";

  /** One ticket of the checkout, flattened from its line, with its share of the discounts. */
  private record PricedTicket(
      CheckoutResponse.Line line,
      CheckoutResponse.Ticket ticket,
      long groupDiscount,
      long voucherDiscount) {}

  private final CheckoutService checkoutService;
  private final ReservationRedisRepository reservationRepository;
  private final SessionBookingCache sessionCache;
  private final CatalogEventRepository eventRepository;
  private final CatalogEventSessionRepository sessionRepository;
  private final OrderRepository orderRepository;
  private final OrderItemRepository orderItemRepository;
  private final VoucherRepository voucherRepository;
  private final PaymentSessionAdapter paymentSessionAdapter;
  private final TicketOrderAdapter ticketOrderAdapter;
  private final ReservationProperties reservationProperties;
  private final OrderProperties orderProperties;
  private final TransactionTemplate transactionTemplate;

  public OrderServiceImpl(
      CheckoutService checkoutService,
      ReservationRedisRepository reservationRepository,
      SessionBookingCache sessionCache,
      CatalogEventRepository eventRepository,
      CatalogEventSessionRepository sessionRepository,
      OrderRepository orderRepository,
      OrderItemRepository orderItemRepository,
      VoucherRepository voucherRepository,
      PaymentSessionAdapter paymentSessionAdapter,
      TicketOrderAdapter ticketOrderAdapter,
      ReservationProperties reservationProperties,
      OrderProperties orderProperties,
      PlatformTransactionManager transactionManager) {
    this.checkoutService = checkoutService;
    this.reservationRepository = reservationRepository;
    this.sessionCache = sessionCache;
    this.eventRepository = eventRepository;
    this.sessionRepository = sessionRepository;
    this.orderRepository = orderRepository;
    this.orderItemRepository = orderItemRepository;
    this.voucherRepository = voucherRepository;
    this.paymentSessionAdapter = paymentSessionAdapter;
    this.ticketOrderAdapter = ticketOrderAdapter;
    this.reservationProperties = reservationProperties;
    this.orderProperties = orderProperties;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  @Override
  public OrderResponse create(UUID accountId, CreateOrderRequest request) {
    Instant now = Instant.now();
    UUID reservationId = UUID.fromString(request.reservationId());
    // Same rules and prices as the checkout summary the buyer confirmed.
    CheckoutResponse checkout = checkoutService.getCheckout(accountId, reservationId);
    if (orderRepository.findByReservationId(reservationId).isPresent()) {
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ORDERED);
    }
    StoredReservation stored =
        reservationRepository
            .find(reservationId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND));

    SessionBookingSnapshot session =
        sessionCache
            .findSession(checkout.sessionId())
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_SESSION_NOT_FOUND));
    ErrorCode saleBlocker = SaleRules.saleBlocker(session, now);
    if (saleBlocker != null) {
      throw new BusinessException(saleBlocker);
    }
    CheckoutResponse.Recipient recipient = checkout.recipient();
    if (recipient == null) {
      throw new BusinessException(ErrorCode.BOOKING_RECIPIENT_REQUIRED);
    }
    if (session.recipientIdentityRequired() && recipient.identityNumber() == null) {
      throw new BusinessException(ErrorCode.BOOKING_RECIPIENT_IDENTITY_REQUIRED);
    }
    Voucher voucher = requireApplicableVoucher(checkout, stored);
    if (checkout.totalAmount() <= 0) {
      throw new BusinessException(ErrorCode.BOOKING_FREE_ORDER_UNSUPPORTED);
    }
    Long expectedAmount = request.expectedPayableAmount();
    if (expectedAmount != null && expectedAmount != checkout.totalAmount()) {
      // The buyer confirmed another amount: do not create the order, show the current one.
      Map<String, Object> detail = Map.of("payableAmount", checkout.totalAmount());
      throw new BusinessException(
          ErrorCode.BOOKING_PRICE_CHANGED,
          ErrorCode.BOOKING_PRICE_CHANGED.getMessage(),
          List.of(detail));
    }
    CatalogEvent event =
        eventRepository
            .findById(checkout.eventId())
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_SESSION_NOT_FOUND));

    List<PricedTicket> tickets = allocateDiscounts(checkout, voucher);
    Order order = buildOrder(accountId, checkout, stored, session, event, voucher);
    Instant holdUntil =
        stored
            .expiresAt()
            .plus(orderProperties.getPaymentGrace())
            .plus(orderProperties.getHoldMargin());

    Order saved;
    try {
      saved =
          transactionTemplate.execute(
              status -> persistAndHold(order, tickets, event, voucher, now, holdUntil));
    } catch (DataIntegrityViolationException ex) {
      // A concurrent request with another Idempotency-Key ordered the same reservation first.
      throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ORDERED);
    }
    log.info(
        "Account {} created order {} from reservation {}: payable {} until {}",
        accountId,
        saved.getId(),
        reservationId,
        saved.getPayableAmount(),
        saved.getExpiresAt());
    List<OrderItem> items = orderItemRepository.findByOrderId(saved.getId());
    // A new order has no payment transaction and no tickets yet: nothing to look up.
    return toResponse(saved, items, now, false);
  }

  @Override
  public PageResponse<OrderSummaryResponse> list(UUID accountId, ListOrdersRequest request) {
    Instant serverTime = Instant.now();
    Sort sort = Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));
    Pageable pageable = PageRequest.of(request.getPage(), request.getSize(), sort);
    Order.Status status = request.resolvedStatus();
    Page<Order> page;
    if (status == null) {
      page = orderRepository.findByBuyerAccountId(accountId, pageable);
    } else {
      page = orderRepository.findByBuyerAccountIdAndStatus(accountId, status, pageable);
    }

    Set<UUID> orderIds = new HashSet<>();
    Set<UUID> eventIds = new HashSet<>();
    Set<UUID> sessionIds = new HashSet<>();
    for (Order order : page.getContent()) {
      orderIds.add(order.getId());
      eventIds.add(order.getEventId());
      sessionIds.add(order.getSessionId());
    }
    Map<UUID, Integer> ticketCounts = new HashMap<>();
    if (!orderIds.isEmpty()) {
      for (OrderItem item : orderItemRepository.findByOrderIdIn(orderIds)) {
        ticketCounts.merge(item.getOrderId(), item.getQuantity(), Integer::sum);
      }
    }
    Map<UUID, CatalogEvent> events = new HashMap<>();
    for (CatalogEvent event : eventRepository.findAllById(eventIds)) {
      events.put(event.getId(), event);
    }
    Map<UUID, CatalogEventSession> sessions = new HashMap<>();
    for (CatalogEventSession session : sessionRepository.findAllById(sessionIds)) {
      sessions.put(session.getId(), session);
    }

    List<OrderSummaryResponse> content = new ArrayList<>();
    for (Order order : page.getContent()) {
      CatalogEvent event = events.get(order.getEventId());
      CatalogEventSession session = sessions.get(order.getSessionId());
      content.add(
          new OrderSummaryResponse(
              order.getId(),
              order.getStatus(),
              order.getEventId(),
              eventName(event),
              venueName(event),
              venueAddress(event),
              order.getSessionId(),
              session == null ? null : session.getSessionNo(),
              order.getSessionStartAt(),
              ticketCounts.getOrDefault(order.getId(), 0),
              order.getPayableAmount(),
              CURRENCY_VND,
              order.getCreatedAt(),
              order.getExpiresAt(),
              order.getPaidAt(),
              serverTime));
    }
    return PageMapper.toPageResponse(page, content);
  }

  @Override
  public OrderResponse get(UUID accountId, UUID orderId) {
    Order order = requireOwned(accountId, orderId);
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
    return toResponse(order, items, Instant.now(), true);
  }

  @Override
  public PaymentSessionResponse createPaymentSession(
      UUID accountId, UUID orderId, String idempotencyKey, CreatePaymentSessionRequest request) {
    Instant now = Instant.now();
    Order order = requireOwned(accountId, orderId);
    switch (order.getStatus()) {
      case PENDING_PAYMENT -> {
        // Payable: checked below against the payment time.
      }
      case PAID, CANCELLATION_PENDING ->
          throw new BusinessException(ErrorCode.BOOKING_ORDER_ALREADY_PAID);
      case CANCELLED -> throw new BusinessException(ErrorCode.BOOKING_ORDER_CANCELLED);
      default -> throw new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND);
    }
    if (order.getExpiresAt() == null || !now.isBefore(order.getExpiresAt())) {
      throw new BusinessException(ErrorCode.BOOKING_ORDER_PAYMENT_EXPIRED);
    }

    // Payment keys are unique across orders and limited to 255 characters, so the buyer key is
    // scoped to the order and hashed.
    String paymentKey = orderId + ":" + sha256(idempotencyKey);
    PaymentSessionResult session =
        paymentSessionAdapter.createSession(
            orderId,
            accountId,
            request.methodCode(),
            order.getPayableAmount(),
            order.getExpiresAt(),
            ORDER_INFO_PREFIX + orderId,
            paymentKey);
    log.info(
        "Account {} opened payment transaction {} for order {} with {}",
        accountId,
        session.paymentTransactionId(),
        orderId,
        request.methodCode());
    return new PaymentSessionResponse(
        orderId,
        session.paymentTransactionId(),
        request.methodCode(),
        session.provider(),
        session.status(),
        session.payUrl(),
        session.qrCodeUrl(),
        session.deeplink(),
        order.getPayableAmount(),
        CURRENCY_VND,
        session.expiresAt());
  }

  /**
   * The voucher the reservation holds, when it still applies to the tickets; the buyer must remove
   * a voucher that stopped applying before ordering.
   *
   * @return null without a voucher
   */
  private Voucher requireApplicableVoucher(CheckoutResponse checkout, StoredReservation stored) {
    CheckoutResponse.AppliedVoucher applied = checkout.voucher();
    if (applied == null || stored.voucherId() == null) {
      return null;
    }
    if (!applied.applicable()) {
      ErrorCode blocker =
          ErrorCode.fromName(applied.unavailableCode()).orElse(ErrorCode.BOOKING_VOUCHER_NOT_FOUND);
      Voucher blocked = voucherRepository.findById(stored.voucherId()).orElse(null);
      throw VoucherRules.blockedException(blocker, blocked);
    }
    return voucherRepository
        .findById(stored.voucherId())
        .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_VOUCHER_NOT_FOUND));
  }

  /**
   * Spreads each group discount over the tickets of its line and the voucher discount over the
   * tickets it applies to, in proportion to their prices, so every ticket knows what it paid.
   */
  private static List<PricedTicket> allocateDiscounts(CheckoutResponse checkout, Voucher voucher) {
    List<CheckoutResponse.Line> lines = checkout.lines();
    List<CheckoutResponse.Line> ticketLines = new ArrayList<>();
    List<CheckoutResponse.Ticket> tickets = new ArrayList<>();
    List<Long> groupShares = new ArrayList<>();
    for (CheckoutResponse.Line line : lines) {
      List<Long> prices = new ArrayList<>();
      for (CheckoutResponse.Ticket ticket : line.tickets()) {
        prices.add(ticket.salePrice());
      }
      List<Long> shares = allocate(line.groupDiscountAmount(), prices);
      for (int i = 0; i < line.tickets().size(); i++) {
        ticketLines.add(line);
        tickets.add(line.tickets().get(i));
        groupShares.add(shares.get(i));
      }
    }

    Set<String> eligibleTypes = Set.of();
    if (voucher != null) {
      eligibleTypes = CheckoutPricing.voucherEligibleTicketTypeIds(voucher, lines);
    }
    List<Long> voucherBases = new ArrayList<>();
    for (int i = 0; i < tickets.size(); i++) {
      long base = 0;
      if (eligibleTypes.contains(ticketLines.get(i).ticketTypeId())) {
        base = tickets.get(i).salePrice() - groupShares.get(i);
      }
      voucherBases.add(base);
    }
    List<Long> voucherShares = allocate(checkout.voucherDiscountAmount(), voucherBases);

    List<PricedTicket> result = new ArrayList<>();
    for (int i = 0; i < tickets.size(); i++) {
      result.add(
          new PricedTicket(
              ticketLines.get(i), tickets.get(i), groupShares.get(i), voucherShares.get(i)));
    }
    return result;
  }

  /**
   * Splits {@code total} in proportion to {@code weights}, rounding down and giving the remainder
   * one unit at a time from the first weight. No share exceeds its weight while {@code total} does
   * not exceed their sum.
   */
  private static List<Long> allocate(long total, List<Long> weights) {
    long weightSum = 0;
    for (long weight : weights) {
      weightSum += weight;
    }
    List<Long> shares = new ArrayList<>();
    long given = 0;
    for (long weight : weights) {
      long share = 0;
      if (total > 0 && weightSum > 0) {
        share = Math.multiplyExact(total, weight) / weightSum;
      }
      shares.add(share);
      given += share;
    }
    long left = Math.min(total, weightSum) - given;
    while (left > 0) {
      for (int i = 0; i < shares.size() && left > 0; i++) {
        if (shares.get(i) < weights.get(i)) {
          shares.set(i, shares.get(i) + 1);
          left--;
        }
      }
    }
    return shares;
  }

  private Order buildOrder(
      UUID accountId,
      CheckoutResponse checkout,
      StoredReservation stored,
      SessionBookingSnapshot session,
      CatalogEvent event,
      Voucher voucher) {
    long voucherDiscount = checkout.voucherDiscountAmount();
    long organizerDiscount = checkout.groupDiscountAmount();
    long platformDiscount = 0;
    if (voucher != null && voucher.getSponsorType() == Voucher.SponsorType.PLATFORM) {
      platformDiscount = voucherDiscount;
    } else {
      organizerDiscount += voucherDiscount;
    }
    CheckoutResponse.Recipient recipient = checkout.recipient();
    return Order.builder()
        .buyerAccountId(accountId)
        .eventId(checkout.eventId())
        .orgId(event.getOrgId())
        .sessionId(UUID.fromString(checkout.sessionId()))
        .sessionStartAt(session.startsAt())
        .status(Order.Status.PENDING_PAYMENT)
        .contactName(recipient.fullName())
        .contactEmail(recipient.email())
        .contactPhone(recipient.phone())
        .subtotalAmount(checkout.subtotalAmount())
        .organizerDiscountAmount(organizerDiscount)
        .platformDiscountAmount(platformDiscount)
        .voucherId(voucher == null ? null : voucher.getId())
        .voucherDiscountAmount(voucher == null ? 0 : voucherDiscount)
        .payableAmount(checkout.subtotalAmount() - organizerDiscount - platformDiscount)
        .refundPolicySnapshot(event.getRefundPolicySnapshot())
        .reservationId(stored.id())
        .expiresAt(stored.expiresAt())
        .build();
  }

  /**
   * Writes the order and its tickets, then moves the hold onto the order in Redis. A refused hold
   * rolls the order back; a hold whose order is never committed is released by the expiry worker.
   */
  private Order persistAndHold(
      Order order,
      List<PricedTicket> tickets,
      CatalogEvent event,
      Voucher voucher,
      Instant now,
      Instant holdUntil) {
    Order saved = orderRepository.saveAndFlush(order);
    boolean platformVoucher =
        voucher != null && voucher.getSponsorType() == Voucher.SponsorType.PLATFORM;
    List<OrderItem> items = new ArrayList<>();
    for (PricedTicket priced : tickets) {
      long salePrice = priced.ticket().salePrice();
      long discount = priced.groupDiscount() + priced.voucherDiscount();
      // The organizer is charged on what it receives: a platform voucher does not lower the
      // fee base, an organizer discount does (discount-promotion-business 2.1, 2.2).
      long organizerDiscount = priced.groupDiscount();
      if (!platformVoucher) {
        organizerDiscount += priced.voucherDiscount();
      }
      long feeBase = salePrice - organizerDiscount;
      items.add(
          OrderItem.builder()
              .orderId(saved.getId())
              .sessionId(saved.getSessionId())
              .ticketClassId(UUID.fromString(priced.line().ticketTypeId()))
              .ticketClassName(priced.line().ticketTypeName().vi())
              .sessionSeatId(priced.ticket().seatId())
              .seatLabel(priced.ticket().seatLabel())
              .quantity(1)
              .listPrice(priced.line().listPrice())
              .salePrice(salePrice)
              .discountAllocated(discount)
              .paidPrice(salePrice - discount)
              .platformFeeRateBp(event.getFeeRateBp())
              .platformFeeAmount(platformFee(feeBase, event.getFeeRateBp()))
              .status(OrderItem.Status.VALID)
              .build());
    }
    orderItemRepository.saveAll(items);

    OrderHoldWrite hold =
        reservationRepository.holdForOrder(
            saved.getReservationId(),
            saved.getBuyerAccountId(),
            saved.getId(),
            now,
            holdUntil,
            reservationProperties.getRetention());
    switch (hold) {
      case ORDERED -> {
        return saved;
      }
      case ALREADY_ORDERED ->
          throw new BusinessException(ErrorCode.BOOKING_RESERVATION_ALREADY_ORDERED);
      case RELEASED -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_RELEASED);
      case EXPIRED -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_EXPIRED);
      case NOT_FOUND -> throw new BusinessException(ErrorCode.BOOKING_RESERVATION_NOT_FOUND);
      default -> throw new IllegalStateException("Unknown order hold result " + hold);
    }
  }

  /** Platform fee of one ticket, rounded half up to whole VND like the Catalog fee preview. */
  private static long platformFee(long base, int rateBp) {
    if (base <= 0) {
      return 0;
    }
    return (Math.multiplyExact(base, rateBp) + BASIS_POINTS / 2) / BASIS_POINTS;
  }

  private Order requireOwned(UUID accountId, UUID orderId) {
    // Another account's order is reported as missing so ids cannot be probed.
    return orderRepository
        .findByIdAndBuyerAccountId(orderId, accountId)
        .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));
  }

  private OrderResponse toResponse(
      Order order, List<OrderItem> items, Instant now, boolean lookUpRelated) {
    CatalogEvent event = eventRepository.findById(order.getEventId()).orElse(null);
    CatalogEventSession session = sessionRepository.findById(order.getSessionId()).orElse(null);
    String voucherCode = null;
    if (order.getVoucherId() != null) {
      voucherCode =
          voucherRepository.findById(order.getVoucherId()).map(Voucher::getCode).orElse(null);
    }

    List<OrderItem> sorted = new ArrayList<>(items);
    sorted.sort(
        Comparator.comparing(OrderItem::getTicketClassName, Comparator.nullsLast(String::compareTo))
            .thenComparing(OrderItem::getSeatLabel, Comparator.nullsLast(String::compareTo)));
    Map<UUID, TicketOrderAdapter.IssuedTicket> ticketsByItem = Map.of();
    OrderResponse.Payment payment = null;
    if (lookUpRelated) {
      ticketsByItem = findIssuedTickets(order);
      payment = findPayment(order);
    }
    List<OrderResponse.Item> itemResponses = new ArrayList<>();
    for (OrderItem item : sorted) {
      TicketOrderAdapter.IssuedTicket ticket = ticketsByItem.get(item.getId());
      UUID ticketId = ticket == null ? null : ticket.ticketId();
      String ticketStatus = ticket == null ? null : ticket.status();
      SeatType seatType = item.getSessionSeatId() == null ? SeatType.GA : SeatType.NUMBERED;
      long discount = item.getDiscountAllocated() == null ? 0 : item.getDiscountAllocated();
      itemResponses.add(
          new OrderResponse.Item(
              item.getId(),
              item.getTicketClassId(),
              item.getTicketClassName(),
              seatType,
              1,
              item.getSessionSeatId(),
              item.getSeatLabel(),
              item.getListPrice(),
              item.getSalePrice(),
              discount,
              item.getPaidPrice(),
              item.getStatus(),
              ticketId,
              ticketStatus));
    }

    long remainingSeconds = 0;
    boolean payable = order.getStatus() == Order.Status.PENDING_PAYMENT;
    if (payable && order.getExpiresAt() != null && now.isBefore(order.getExpiresAt())) {
      remainingSeconds = Duration.between(now, order.getExpiresAt()).toSeconds();
    }
    long organizerDiscount = nullToZero(order.getOrganizerDiscountAmount());
    long platformDiscount = nullToZero(order.getPlatformDiscountAmount());
    OrderResponse.Recipient recipient = null;
    if (order.getContactEmail() != null) {
      recipient =
          new OrderResponse.Recipient(
              order.getContactName(), order.getContactEmail(), order.getContactPhone());
    }
    return new OrderResponse(
        order.getId(),
        order.getReservationId(),
        order.getStatus(),
        order.getEventId(),
        eventName(event),
        venueName(event),
        venueAddress(event),
        order.getSessionId(),
        session == null ? null : session.getSessionNo(),
        order.getSessionStartAt(),
        session == null ? null : session.getEndsAt(),
        order.getCreatedAt(),
        order.getExpiresAt(),
        remainingSeconds,
        order.getPaidAt(),
        order.getCancelledAt(),
        CURRENCY_VND,
        recipient,
        voucherCode,
        order.getSubtotalAmount(),
        organizerDiscount,
        platformDiscount,
        organizerDiscount + platformDiscount,
        order.getPayableAmount(),
        itemResponses,
        now,
        payment);
  }

  /**
   * Status, method and link of the order's payment as Payment aggregates it (SUCCESS, PENDING,
   * FAILED, CANCELLED or EXPIRED). Payment being down or unaware of the order leaves it null: the
   * order itself is still readable.
   */
  private OrderResponse.Payment findPayment(Order order) {
    OrderPaymentStatus status;
    try {
      status = paymentSessionAdapter.getOrderPaymentStatus(order.getId());
    } catch (RuntimeException ex) {
      log.warn("Payment of order {} is unavailable; answering without it", order.getId());
      return null;
    }
    if (OrderPaymentStatus.NONE.equals(status.status())) {
      return null;
    }
    boolean paid = OrderPaymentStatus.SUCCESS.equals(status.status());
    String providerTransId = null;
    if (paid) {
      providerTransId = status.providerTransId();
    }
    // Payment sends payUrl and expiresAt only for a PENDING transaction.
    return new OrderResponse.Payment(
        status.status(),
        status.methodCode(),
        status.methodName(),
        providerTransId,
        status.payUrl(),
        status.expiresAt());
  }

  /** Tickets Ticketing issued for a paid order, by order item; empty when not issued yet. */
  private Map<UUID, TicketOrderAdapter.IssuedTicket> findIssuedTickets(Order order) {
    if (order.getStatus() != Order.Status.PAID) {
      return Map.of();
    }
    List<TicketOrderAdapter.IssuedTicket> issued;
    try {
      issued = ticketOrderAdapter.listTicketsByOrder(order.getId());
    } catch (RuntimeException ex) {
      log.warn("Ticketing is unavailable for order {}; answering without tickets", order.getId());
      return Map.of();
    }
    Map<UUID, TicketOrderAdapter.IssuedTicket> byItem = new HashMap<>();
    for (TicketOrderAdapter.IssuedTicket ticket : issued) {
      byItem.put(ticket.orderItemId(), ticket);
    }
    return byItem;
  }

  private static LocalizedText eventName(CatalogEvent event) {
    if (event == null) {
      return null;
    }
    return new LocalizedText(event.getNameVi(), event.getNameEn());
  }

  private static LocalizedText venueName(CatalogEvent event) {
    if (event == null || event.getVenueNameVi() == null) {
      return null;
    }
    return new LocalizedText(event.getVenueNameVi(), event.getVenueNameEn());
  }

  private static LocalizedText venueAddress(CatalogEvent event) {
    if (event == null || event.getVenueAddressVi() == null) {
      return null;
    }
    return new LocalizedText(event.getVenueAddressVi(), event.getVenueAddressEn());
  }

  private static long nullToZero(Long value) {
    return value == null ? 0 : value;
  }

  private static String sha256(String value) {
    try {
      MessageDigest digest = MessageDigest.getInstance("SHA-256");
      byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
      return HexFormat.of().formatHex(hash);
    } catch (NoSuchAlgorithmException ex) {
      throw new IllegalStateException("SHA-256 is not available", ex);
    }
  }
}
