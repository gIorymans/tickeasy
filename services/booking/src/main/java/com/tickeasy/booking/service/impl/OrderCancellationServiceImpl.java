package com.tickeasy.booking.service.impl;

import com.tickeasy.booking.config.RefundProperties;
import com.tickeasy.booking.event.producer.OrderEventProducer;
import com.tickeasy.booking.grpc.TicketOrderAdapter;
import com.tickeasy.booking.model.dto.cancellation.CancellationQuoteResponse;
import com.tickeasy.booking.model.dto.cancellation.CreateCancellationResult;
import com.tickeasy.booking.model.dto.cancellation.CreateOrderCancellationRequest;
import com.tickeasy.booking.model.dto.cancellation.OrderCancellationResponse;
import com.tickeasy.booking.model.dto.event.OrderCancelledPayload;
import com.tickeasy.booking.model.dto.event.OrderRefundRequestedPayload;
import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.booking.model.entity.OrderCancellation;
import com.tickeasy.booking.model.entity.OrderItem;
import com.tickeasy.booking.model.entity.RefundBatchItem;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.repository.OrderCancellationRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.OrderRepository;
import com.tickeasy.booking.repository.RefundBatchItemRepository;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.service.OrderCancellationService;
import com.tickeasy.booking.service.PaymentRefundPort;
import com.tickeasy.booking.service.PaymentRefundSummaryPort;
import com.tickeasy.booking.service.support.RefundPolicyEvaluator;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import io.grpc.StatusRuntimeException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
public class OrderCancellationServiceImpl implements OrderCancellationService {

  public static final String BLOCKED_TICKET_CHECKED_IN = "TICKET_CHECKED_IN";
  public static final String BLOCKED_CANCELLATION_IN_PROGRESS = "CANCELLATION_IN_PROGRESS";
  public static final String BLOCKED_ORDER_ALREADY_CANCELLED = "ORDER_ALREADY_CANCELLED";
  public static final String BLOCKED_ORDER_NOT_PAID = "ORDER_NOT_PAID";
  public static final String BLOCKED_TICKET_NOT_CANCELLABLE = "TICKET_NOT_CANCELLABLE";
  public static final String BLOCKED_REFUND_LIMIT_EXCEEDED = "REFUND_LIMIT_EXCEEDED";

  private static final String SOURCE_TYPE_BUYER_CANCELLATION = "BUYER_CANCELLATION";
  private static final String REASON_BUYER_CANCELLED = "BUYER_CANCELLED";
  private static final String TICKET_STATUS_CHECKED_IN = "CHECKED_IN";
  private static final String TICKETING_ALREADY_CHECKED_IN = "TICKET_ALREADY_CHECKED_IN";
  private static final String CURRENCY_VND = "VND";
  private static final String BUYER_CANCEL_KEY_PREFIX = "buyer-cancel:";
  private static final Pattern IDEMPOTENCY_KEY_PATTERN = Pattern.compile("^[\\x21-\\x7E]{1,255}$");

  private final OrderRepository orderRepository;
  private final OrderItemRepository orderItemRepository;
  private final OrderCancellationRepository orderCancellationRepository;
  private final RefundBatchItemRepository refundBatchItemRepository;
  private final VoucherRepository voucherRepository;
  private final TicketOrderAdapter ticketOrderAdapter;
  private final OrderEventProducer orderEventProducer;
  private final PaymentRefundPort paymentRefundPort;
  private final PaymentRefundSummaryPort paymentRefundSummaryPort;
  private final RefundProperties refundProperties;
  private final Clock clock;
  private final TransactionTemplate transactionTemplate;

  public OrderCancellationServiceImpl(
      OrderRepository orderRepository,
      OrderItemRepository orderItemRepository,
      OrderCancellationRepository orderCancellationRepository,
      RefundBatchItemRepository refundBatchItemRepository,
      VoucherRepository voucherRepository,
      TicketOrderAdapter ticketOrderAdapter,
      OrderEventProducer orderEventProducer,
      PaymentRefundPort paymentRefundPort,
      PaymentRefundSummaryPort paymentRefundSummaryPort,
      RefundProperties refundProperties,
      Clock clock,
      PlatformTransactionManager transactionManager) {
    this.orderRepository = orderRepository;
    this.orderItemRepository = orderItemRepository;
    this.orderCancellationRepository = orderCancellationRepository;
    this.refundBatchItemRepository = refundBatchItemRepository;
    this.voucherRepository = voucherRepository;
    this.ticketOrderAdapter = ticketOrderAdapter;
    this.orderEventProducer = orderEventProducer;
    this.paymentRefundPort = paymentRefundPort;
    this.paymentRefundSummaryPort = paymentRefundSummaryPort;
    this.refundProperties = refundProperties;
    this.clock = clock;
    this.transactionTemplate = new TransactionTemplate(transactionManager);
  }

  private record Tx1Outcome(
      UUID pendingCancellationId, CreateCancellationResult finishedResult, String rejectedReason) {
    static Tx1Outcome proceed(UUID cancellationId) {
      return new Tx1Outcome(cancellationId, null, null);
    }

    static Tx1Outcome finished(OrderCancellationResponse response, boolean completedImmediately) {
      return new Tx1Outcome(
          null, new CreateCancellationResult(response, completedImmediately), null);
    }

    static Tx1Outcome rejected(String reason) {
      return new Tx1Outcome(null, null, reason);
    }
  }

  private record Tx2Outcome(CreateCancellationResult result, String rejectedReason) {
    static Tx2Outcome completed(OrderCancellationResponse response, boolean completedImmediately) {
      return new Tx2Outcome(new CreateCancellationResult(response, completedImmediately), null);
    }

    static Tx2Outcome rejected(String reason) {
      return new Tx2Outcome(null, reason);
    }
  }

  @Override
  public CancellationQuoteResponse getQuote(UUID buyerAccountId, UUID orderId) {
    Instant now = Instant.now(clock);
    Order order =
        orderRepository
            .findByIdAndBuyerAccountId(orderId, buyerAccountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));
    List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
    Optional<OrderCancellation> existingCancellation =
        orderCancellationRepository.findByOrderId(orderId);
    boolean hasActiveBatchItem =
        refundBatchItemRepository.existsByOrderIdAndStatusNot(
            orderId, RefundBatchItem.Status.SUCCEEDED);

    Map<UUID, TicketOrderAdapter.IssuedTicket> ticketsByItem = Map.of();
    if (order.getStatus() == Order.Status.PAID) {
      ticketsByItem = loadIssuedTickets(orderId);
    }

    boolean hasActiveCancellation =
        existingCancellation
            .map(
                c ->
                    c.getStatus() == OrderCancellation.Status.PENDING
                        || c.getStatus() == OrderCancellation.Status.PROCESSING
                        || c.getStatus() == OrderCancellation.Status.FAILED)
            .orElse(false);

    RefundPolicyEvaluator.Evaluation evaluation =
        RefundPolicyEvaluator.evaluate(
            order.getRefundPolicySnapshot(),
            order.getPayableAmount(),
            order.getSessionStartAt(),
            now);

    boolean cancellable = evaluation.cancellable();
    String blockedReason = evaluation.blockedReason();

    if (hasActiveCancellation
        || order.getStatus() == Order.Status.CANCELLATION_PENDING
        || order.getRefundStatus() == Order.RefundStatus.PENDING
        || hasActiveBatchItem) {
      cancellable = false;
      blockedReason = BLOCKED_CANCELLATION_IN_PROGRESS;
    } else if (order.getStatus() != Order.Status.PAID) {
      cancellable = false;
      blockedReason =
          order.getStatus() == Order.Status.CANCELLED
              ? BLOCKED_ORDER_ALREADY_CANCELLED
              : BLOCKED_ORDER_NOT_PAID;
    } else if (order.getRefundStatus() == Order.RefundStatus.FULLY_REFUNDED) {
      cancellable = false;
      blockedReason = BLOCKED_REFUND_LIMIT_EXCEEDED;
    } else if (cancellable && hasCheckedInTicket(ticketsByItem)) {
      cancellable = false;
      blockedReason = BLOCKED_TICKET_CHECKED_IN;
    }

    CancellationQuoteResponse.NextTier nextTier =
        evaluation.nextTier() == null
            ? null
            : new CancellationQuoteResponse.NextTier(
                evaluation.nextTier().startsAt(), evaluation.nextTier().refundRateBp());
    CancellationQuoteResponse.AppliedVoucher appliedVoucher = resolveAppliedVoucher(order);
    List<CancellationQuoteResponse.QuoteTicket> quoteTickets =
        buildQuoteTickets(items, ticketsByItem);

    return new CancellationQuoteResponse(
        order.getId(),
        cancellable,
        blockedReason,
        order.getPayableAmount(),
        evaluation.refundRateBp(),
        evaluation.refundAmount(),
        evaluation.retainedAmount(),
        evaluation.appliedMinHoursBeforeSession(),
        nextTier,
        appliedVoucher,
        quoteTickets,
        now);
  }

  @Override
  public CreateCancellationResult createCancellation(
      UUID buyerAccountId,
      UUID orderId,
      String idempotencyKey,
      CreateOrderCancellationRequest request) {
    String normalizedKey = validateIdempotencyKey(idempotencyKey);
    Optional<OrderCancellation> byKey =
        orderCancellationRepository.findByIdempotencyKey(normalizedKey);
    if (byKey.isPresent()) {
      return handleExistingByKey(byKey.get(), buyerAccountId, orderId);
    }

    String reason = request == null ? null : request.reason();
    Tx1Outcome tx1;
    try {
      tx1 =
          transactionTemplate.execute(
              status ->
                  createOrLoadPendingCancellation(buyerAccountId, orderId, normalizedKey, reason));
    } catch (DataIntegrityViolationException ex) {
      return resolveAfterConstraintViolation(buyerAccountId, orderId, normalizedKey);
    }

    if (tx1 == null) {
      throw new IllegalStateException("Cancellation transaction returned null");
    }
    if (tx1.rejectedReason() != null) {
      throw rejectedException(tx1.rejectedReason());
    }
    if (tx1.finishedResult() != null) {
      return tx1.finishedResult();
    }

    UUID cancellationId = tx1.pendingCancellationId();
    return prepareAndFinalize(orderId, cancellationId);
  }

  @Override
  public OrderCancellationResponse getCancellation(UUID buyerAccountId, UUID orderId) {
    Order order =
        orderRepository
            .findByIdAndBuyerAccountId(orderId, buyerAccountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));
    OrderCancellation cancellation =
        orderCancellationRepository
            .findByOrderId(orderId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_CANCELLATION_NOT_FOUND));
    return toResponse(cancellation, order);
  }

  private Tx1Outcome createOrLoadPendingCancellation(
      UUID buyerAccountId, UUID orderId, String idempotencyKey, String reason) {
    Order order =
        orderRepository
            .findByIdForUpdate(orderId)
            .filter(o -> buyerAccountId.equals(o.getBuyerAccountId()))
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));

    Optional<OrderCancellation> existingOpt = orderCancellationRepository.findByOrderId(orderId);
    if (existingOpt.isPresent()) {
      OrderCancellation existing = existingOpt.get();
      if (!idempotencyKey.equals(existing.getIdempotencyKey())) {
        throw new BusinessException(ErrorCode.BOOKING_CANCELLATION_EXISTS);
      }
      if (existing.getStatus() == OrderCancellation.Status.REJECTED) {
        return Tx1Outcome.rejected(defaultBlockedReason(existing.getFailureCode()));
      }
      if (existing.getStatus() != OrderCancellation.Status.PENDING) {
        return Tx1Outcome.finished(
            toResponse(existing, order),
            existing.getStatus() == OrderCancellation.Status.COMPLETED);
      }
      return Tx1Outcome.proceed(existing.getId());
    }

    if (refundBatchItemRepository.existsByOrderIdAndStatusNot(
        orderId, RefundBatchItem.Status.SUCCEEDED)) {
      throw rejectedException(BLOCKED_CANCELLATION_IN_PROGRESS);
    }

    if (order.getStatus() != Order.Status.PAID) {
      String reasonCode =
          switch (order.getStatus()) {
            case CANCELLATION_PENDING -> BLOCKED_CANCELLATION_IN_PROGRESS;
            case CANCELLED -> BLOCKED_ORDER_ALREADY_CANCELLED;
            default -> BLOCKED_ORDER_NOT_PAID;
          };
      throw rejectedException(reasonCode);
    }

    if (order.getRefundStatus() == Order.RefundStatus.PENDING) {
      throw rejectedException(BLOCKED_CANCELLATION_IN_PROGRESS);
    }
    if (order.getRefundStatus() == Order.RefundStatus.FULLY_REFUNDED) {
      throw rejectedException(BLOCKED_REFUND_LIMIT_EXCEEDED);
    }

    Instant now = Instant.now(clock);
    RefundPolicyEvaluator.Evaluation evaluation =
        RefundPolicyEvaluator.evaluate(
            order.getRefundPolicySnapshot(),
            order.getPayableAmount(),
            order.getSessionStartAt(),
            now);
    if (!evaluation.cancellable()) {
      throw rejectedException(evaluation.blockedReason());
    }

    OrderCancellation created =
        OrderCancellation.builder()
            .orderId(order.getId())
            .requestedBy(buyerAccountId)
            .status(OrderCancellation.Status.PENDING)
            .reason(reason)
            .appliedMinHoursBeforeSession(evaluation.appliedMinHoursBeforeSession())
            .refundRateBp(evaluation.refundRateBp())
            .refundBaseAmount(order.getPayableAmount())
            .refundAmount(evaluation.refundAmount())
            .retainedAmount(evaluation.retainedAmount())
            .feeConfigVersion(resolveFeeConfigVersion(order))
            .idempotencyKey(idempotencyKey)
            .requestedAt(now)
            .build();
    OrderCancellation saved = orderCancellationRepository.saveAndFlush(created);
    return Tx1Outcome.proceed(saved.getId());
  }

  private Tx2Outcome finalizeCancellation(
      UUID orderId, UUID cancellationId, TicketOrderAdapter.PrepareCancellationResult prep) {
    Order order =
        orderRepository
            .findByIdForUpdate(orderId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));
    OrderCancellation cancellation =
        orderCancellationRepository
            .findByIdForUpdate(cancellationId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_CANCELLATION_NOT_FOUND));

    if (cancellation.getStatus() == OrderCancellation.Status.REJECTED) {
      return Tx2Outcome.rejected(defaultBlockedReason(cancellation.getFailureCode()));
    }
    if (cancellation.getStatus() != OrderCancellation.Status.PENDING) {
      return Tx2Outcome.completed(
          toResponse(cancellation, order),
          cancellation.getStatus() == OrderCancellation.Status.COMPLETED);
    }

    Instant now = Instant.now(clock);
    if (!prep.accepted()) {
      String blockedReason = mapTicketingBlockedReason(prep.blockedReason());
      cancellation.setStatus(OrderCancellation.Status.REJECTED);
      cancellation.setFailureCode(blockedReason);
      cancellation.setCompletedAt(now);
      orderCancellationRepository.save(cancellation);
      return Tx2Outcome.rejected(blockedReason);
    }

    String recheckBlockedReason = resolveOrderRecheckBlockedReason(orderId, order);
    if (recheckBlockedReason != null) {
      cancellation.setStatus(OrderCancellation.Status.REJECTED);
      cancellation.setFailureCode(recheckBlockedReason);
      cancellation.setCompletedAt(now);
      orderCancellationRepository.save(cancellation);
      return Tx2Outcome.rejected(recheckBlockedReason);
    }

    if (cancellation.getRefundRateBp() == 0 || cancellation.getRefundAmount() == 0L) {
      cancellation.setStatus(OrderCancellation.Status.COMPLETED);
      cancellation.setCompletedAt(now);
      order.setStatus(Order.Status.CANCELLED);
      if (order.getRefundStatus() == Order.RefundStatus.NONE) {
        order.setRefundStatus(Order.RefundStatus.NONE);
      }
      order.setCancelledAt(now);

      List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
      for (OrderItem item : items) {
        item.setStatus(OrderItem.Status.CANCELLED);
      }
      orderItemRepository.saveAll(items);
      orderRepository.save(order);
      orderCancellationRepository.save(cancellation);

      OrderCancelledPayload payload = buildBuyerCancelledPayload(order, cancellation, items, now);
      orderEventProducer.publishCancelled(payload, null, null);
      log.info(
          "Completed 0% buyer cancellation {} for order {} (refundStatus={})",
          cancellation.getId(), orderId, order.getRefundStatus());
      return Tx2Outcome.completed(toResponse(cancellation, order), true);
    }

    PaymentRefundSummaryPort.OrderRefundSummary summary =
        paymentRefundSummaryPort.getOrderRefundSummary(orderId, null, cancellation.getId());
    if (summary.successfulRefundedAmount()
            + summary.pendingRefundAmount()
            + cancellation.getRefundAmount()
        > order.getPayableAmount()) {
      cancellation.setStatus(OrderCancellation.Status.REJECTED);
      cancellation.setFailureCode(BLOCKED_REFUND_LIMIT_EXCEEDED);
      cancellation.setCompletedAt(now);
      orderCancellationRepository.save(cancellation);
      return Tx2Outcome.rejected(BLOCKED_REFUND_LIMIT_EXCEEDED);
    }

    order.setStatus(Order.Status.CANCELLATION_PENDING);
    order.setRefundStatus(Order.RefundStatus.PENDING);
    cancellation.setStatus(OrderCancellation.Status.PROCESSING);
    orderRepository.save(order);
    orderCancellationRepository.save(cancellation);

    String feeConfigVersion = resolveFeeConfigVersion(order);
    OrderRefundRequestedPayload refundPayload =
        new OrderRefundRequestedPayload(
            order.getId(),
            order.getEventId(),
            order.getOrgId(),
            order.getSessionId(),
            order.getBuyerAccountId(),
            order.getPaymentTransactionId(),
            cancellation.getId(),
            null,
            null,
            SOURCE_TYPE_BUYER_CANCELLATION,
            REASON_BUYER_CANCELLED,
            cancellation.getRefundAmount(),
            CURRENCY_VND,
            BUYER_CANCEL_KEY_PREFIX + cancellation.getId(),
            feeConfigVersion,
            now);
    paymentRefundPort.requestRefund(refundPayload, null, null);
    log.info(
        "Queued refund request {} for buyer cancellation {} of order {} (amount={})",
        refundPayload.idempotencyKey(),
        cancellation.getId(),
        orderId,
        cancellation.getRefundAmount());
    return Tx2Outcome.completed(toResponse(cancellation, order), false);
  }

  private CreateCancellationResult handleExistingByKey(
      OrderCancellation existing, UUID buyerAccountId, UUID orderId) {
    if (!existing.getOrderId().equals(orderId)
        || !existing.getRequestedBy().equals(buyerAccountId)) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_REUSED);
    }
    Order order =
        orderRepository
            .findByIdAndBuyerAccountId(orderId, buyerAccountId)
            .orElseThrow(() -> new BusinessException(ErrorCode.BOOKING_ORDER_NOT_FOUND));
    if (existing.getStatus() == OrderCancellation.Status.REJECTED) {
      throw rejectedException(defaultBlockedReason(existing.getFailureCode()));
    }
    if (existing.getStatus() == OrderCancellation.Status.PENDING) {
      return prepareAndFinalize(orderId, existing.getId());
    }
    return new CreateCancellationResult(
        toResponse(existing, order), existing.getStatus() == OrderCancellation.Status.COMPLETED);
  }

  private CreateCancellationResult prepareAndFinalize(UUID orderId, UUID cancellationId) {
    TicketOrderAdapter.PrepareCancellationResult prep =
        ticketOrderAdapter.prepareOrderCancellation(orderId, cancellationId);
    Tx2Outcome tx2 =
        transactionTemplate.execute(status -> finalizeCancellation(orderId, cancellationId, prep));
    if (tx2 == null) {
      throw new IllegalStateException("Cancellation finalization transaction returned null");
    }
    if (tx2.rejectedReason() != null) {
      if (prep.accepted()) {
        safeRevertTicketing(orderId, cancellationId);
      }
      throw rejectedException(tx2.rejectedReason());
    }
    return tx2.result();
  }

  private String resolveOrderRecheckBlockedReason(UUID orderId, Order order) {
    if (refundBatchItemRepository.existsByOrderIdAndStatusNot(
            orderId, RefundBatchItem.Status.SUCCEEDED)
        || order.getStatus() == Order.Status.CANCELLATION_PENDING
        || order.getRefundStatus() == Order.RefundStatus.PENDING) {
      return BLOCKED_CANCELLATION_IN_PROGRESS;
    }
    if (order.getStatus() == Order.Status.CANCELLED) {
      return BLOCKED_ORDER_ALREADY_CANCELLED;
    }
    if (order.getStatus() != Order.Status.PAID) {
      return BLOCKED_ORDER_NOT_PAID;
    }
    if (order.getRefundStatus() == Order.RefundStatus.FULLY_REFUNDED) {
      return BLOCKED_REFUND_LIMIT_EXCEEDED;
    }
    return null;
  }

  private CreateCancellationResult resolveAfterConstraintViolation(
      UUID buyerAccountId, UUID orderId, String idempotencyKey) {
    Optional<OrderCancellation> byKey =
        orderCancellationRepository.findByIdempotencyKey(idempotencyKey);
    if (byKey.isPresent()) {
      return handleExistingByKey(byKey.get(), buyerAccountId, orderId);
    }
    throw new BusinessException(ErrorCode.BOOKING_CANCELLATION_EXISTS);
  }

  private Map<UUID, TicketOrderAdapter.IssuedTicket> loadIssuedTickets(UUID orderId) {
    List<TicketOrderAdapter.IssuedTicket> issued;
    try {
      issued = ticketOrderAdapter.listTicketsByOrder(orderId);
    } catch (StatusRuntimeException ex) {
      log.error("Ticketing ListTicketsByOrder failed for order {}", orderId, ex);
      throw new BusinessException(ErrorCode.BOOKING_TICKETING_UNAVAILABLE);
    }
    Map<UUID, TicketOrderAdapter.IssuedTicket> byItem = new HashMap<>();
    for (TicketOrderAdapter.IssuedTicket ticket : issued) {
      byItem.put(ticket.orderItemId(), ticket);
    }
    return byItem;
  }

  private boolean hasCheckedInTicket(Map<UUID, TicketOrderAdapter.IssuedTicket> ticketsByItem) {
    for (TicketOrderAdapter.IssuedTicket ticket : ticketsByItem.values()) {
      if (TICKET_STATUS_CHECKED_IN.equals(ticket.status())) {
        return true;
      }
    }
    return false;
  }

  private CancellationQuoteResponse.AppliedVoucher resolveAppliedVoucher(Order order) {
    if (order.getVoucherId() == null) {
      return null;
    }
    String code =
        voucherRepository.findById(order.getVoucherId()).map(Voucher::getCode).orElse(null);
    if (code == null) {
      return null;
    }
    return new CancellationQuoteResponse.AppliedVoucher(code, order.getVoucherDiscountAmount());
  }

  private List<CancellationQuoteResponse.QuoteTicket> buildQuoteTickets(
      List<OrderItem> items, Map<UUID, TicketOrderAdapter.IssuedTicket> ticketsByItem) {
    List<CancellationQuoteResponse.QuoteTicket> result = new ArrayList<>(items.size());
    for (OrderItem item : items) {
      TicketOrderAdapter.IssuedTicket issued = ticketsByItem.get(item.getId());
      result.add(
          new CancellationQuoteResponse.QuoteTicket(
              item.getId(),
              item.getTicketClassId(),
              item.getTicketClassName(),
              item.getSeatLabel(),
              item.getPaidPrice(),
              issued == null ? null : issued.ticketId(),
              issued == null ? null : issued.status()));
    }
    return result;
  }

  private OrderCancelledPayload buildBuyerCancelledPayload(
      Order order, OrderCancellation cancellation, List<OrderItem> items, Instant now) {
    long platformFeeAmount = 0L;
    List<OrderCancelledPayload.Item> payloadItems = new ArrayList<>(items.size());
    for (OrderItem item : items) {
      platformFeeAmount += item.getPlatformFeeAmount();
      SeatType seatType = item.getSessionSeatId() == null ? SeatType.GA : SeatType.NUMBERED;
      payloadItems.add(
          new OrderCancelledPayload.Item(
              item.getId(), item.getTicketClassId(), seatType, item.getSessionSeatId()));
    }
    return new OrderCancelledPayload(
        order.getId(),
        order.getEventId(),
        order.getOrgId(),
        order.getSessionId(),
        order.getBuyerAccountId(),
        Order.Status.CANCELLED.name(),
        order.getRefundStatus().name(),
        REASON_BUYER_CANCELLED,
        true,
        order.getVoucherId(),
        order.getPaymentTransactionId(),
        cancellation.getId(),
        cancellation.getPaymentRefundId(),
        order.getPayableAmount(),
        cancellation.getRefundAmount(),
        cancellation.getRefundAmount(),
        cancellation.getRetainedAmount(),
        platformFeeAmount,
        order.getGatewayPaymentFeeAmount(),
        cancellation.getGatewayRefundFeeAmount(),
        resolveFeeConfigVersion(order),
        CURRENCY_VND,
        now,
        payloadItems);
  }

  private void safeRevertTicketing(UUID orderId, UUID cancellationId) {
    try {
      ticketOrderAdapter.revertOrderCancellation(orderId, cancellationId);
    } catch (RuntimeException ex) {
      log.warn(
          "Failed to revert ticketing lock for order {} cancellation {}",
          orderId,
          cancellationId,
          ex);
    }
  }

  private String resolveFeeConfigVersion(Order order) {
    if (order.getFeeConfigVersion() != null && !order.getFeeConfigVersion().isBlank()) {
      return order.getFeeConfigVersion();
    }
    return refundProperties.getDefaultFeeConfigVersion();
  }

  private static String validateIdempotencyKey(String idempotencyKey) {
    if (idempotencyKey == null || idempotencyKey.isBlank()) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_REQUIRED);
    }
    if (!IDEMPOTENCY_KEY_PATTERN.matcher(idempotencyKey).matches()) {
      throw new BusinessException(ErrorCode.IDEMPOTENCY_KEY_INVALID);
    }
    return idempotencyKey;
  }

  private static String mapTicketingBlockedReason(String ticketingReason) {
    if (TICKETING_ALREADY_CHECKED_IN.equals(ticketingReason)) {
      return BLOCKED_TICKET_CHECKED_IN;
    }
    if (ticketingReason != null && !ticketingReason.isBlank()) {
      return ticketingReason;
    }
    return BLOCKED_TICKET_NOT_CANCELLABLE;
  }

  private static String defaultBlockedReason(String failureCode) {
    return failureCode == null || failureCode.isBlank() ? BLOCKED_TICKET_CHECKED_IN : failureCode;
  }

  private static BusinessException rejectedException(String blockedReason) {
    return new BusinessException(
        ErrorCode.BOOKING_CANCELLATION_REJECTED,
        ErrorCode.BOOKING_CANCELLATION_REJECTED.getMessage(),
        List.of(Map.of("blocked_reason", blockedReason)));
  }

  private static OrderCancellationResponse toResponse(OrderCancellation cancellation, Order order) {
    return new OrderCancellationResponse(
        cancellation.getId(),
        cancellation.getOrderId(),
        cancellation.getStatus(),
        order.getStatus(),
        order.getRefundStatus(),
        cancellation.getReason(),
        cancellation.getAppliedMinHoursBeforeSession(),
        cancellation.getRefundRateBp(),
        cancellation.getRefundBaseAmount(),
        cancellation.getRefundAmount(),
        cancellation.getRetainedAmount(),
        cancellation.getPaymentRefundId(),
        cancellation.getFailureCode(),
        cancellation.getRequestedAt(),
        cancellation.getCompletedAt(),
        cancellation.getUpdatedAt());
  }
}
