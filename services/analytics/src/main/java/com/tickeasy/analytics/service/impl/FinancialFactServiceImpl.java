package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import com.tickeasy.analytics.model.dto.event.OrganizerOrderRefundCompletedPayload;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.PlatformDailyStatRepository;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.service.FinancialFactService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class FinancialFactServiceImpl implements FinancialFactService {

  private static final String SESSION_NAME_PREFIX = "Suất ";

  private final SettlementFinancialFactRepository factRepository;
  private final EventSalesDailyRepository eventSalesDailyRepository;
  private final PlatformDailyStatRepository platformDailyStatRepository;
  private final SessionCheckinStatRepository sessionCheckinStatRepository;
  private final Clock clock;

  @Override
  @Transactional
  public boolean recordOrderPaid(OrderPaidPayload orderPaid, UUID sourceEventId) {
    UUID orderId = UUID.fromString(orderPaid.orderId());
    if (factRepository.existsByOrderIdAndFactType(
        orderId, SettlementFinancialFact.Type.ORDER_PAID)) {
      log.info(
          "Order {} already has an ORDER_PAID fact, skipping event {}", orderId, sourceEventId);
      return false;
    }

    long expectedPayable =
        orderPaid.subtotalAmount()
            - orderPaid.organizerDiscountAmount()
            - orderPaid.platformDiscountAmount();
    if (orderPaid.payableAmount() != expectedPayable) {
      throw new IllegalArgumentException(
          "ORDER_PAID "
              + sourceEventId
              + " payableAmount "
              + orderPaid.payableAmount()
              + " does not match subtotal minus discounts "
              + expectedPayable);
    }

    UUID eventId = UUID.fromString(orderPaid.catalogEventId());
    UUID orgId = UUID.fromString(orderPaid.orgId());
    UUID sessionId = UUID.fromString(orderPaid.sessionId());
    UUID voucherId = orderPaid.voucherId() == null ? null : UUID.fromString(orderPaid.voucherId());
    long platformSubsidy =
        orderPaid.platformSubsidyAmount() != null
            ? orderPaid.platformSubsidyAmount()
            : orderPaid.platformDiscountAmount();

    SettlementFinancialFact fact =
        SettlementFinancialFact.builder()
            .sourceEventId(sourceEventId)
            .factType(SettlementFinancialFact.Type.ORDER_PAID)
            .eventId(eventId)
            .orgId(orgId)
            .sessionId(sessionId)
            .sessionName(SESSION_NAME_PREFIX + orderPaid.sessionNo())
            .sessionStartAt(orderPaid.sessionStartAt())
            .orderId(orderId)
            .voucherId(voucherId)
            .paymentTransactionId(UUID.fromString(orderPaid.paymentTransactionId()))
            .grossAmount(orderPaid.subtotalAmount())
            .organizerDiscountAmount(orderPaid.organizerDiscountAmount())
            .platformDiscountAmount(orderPaid.platformDiscountAmount())
            .payableAmount(orderPaid.payableAmount())
            .platformSubsidyAmount(platformSubsidy)
            .platformFeeAmount(orderPaid.platformFeeAmount())
            .gatewayPaymentFeeAmount(orderPaid.gatewayPaymentFeeAmount())
            .refundedAmount(0L)
            .retainedAmount(0L)
            .gatewayRefundFeeAmount(0L)
            .organizerLiabilityAmount(0L)
            .feeConfigVersion(orderPaid.feeConfigVersion())
            .currency(orderPaid.currency())
            .occurredAt(orderPaid.paidAt())
            .build();
    factRepository.save(fact);

    Instant now = Instant.now(clock);
    LocalDate salesDate = LocalDate.ofInstant(orderPaid.paidAt(), ZoneOffset.UTC);
    int totalTicketsSold = updateSalesDailyOnOrderPaid(orderPaid, eventId, salesDate, now);
    platformDailyStatRepository.upsertOrderPaidDelta(
        salesDate,
        orderPaid.payableAmount(),
        orderPaid.platformFeeAmount(),
        1,
        totalTicketsSold,
        now);

    log.info(
        "Recorded ORDER_PAID fact of order {} for event {}, payable {} {}",
        orderId,
        orderPaid.catalogEventId(),
        orderPaid.payableAmount(),
        orderPaid.currency());
    return true;
  }

  @Override
  @Transactional
  public boolean recordOrderCancelled(OrderCancelledPayload orderCancelled, UUID sourceEventId) {
    String reason = orderCancelled.cancellationReasonType();
    boolean unpaidReason =
        OrderCancelledPayload.REASON_PAYMENT_FAILED.equals(reason)
            || OrderCancelledPayload.REASON_PAYMENT_EXPIRED.equals(reason);

    if (!Boolean.TRUE.equals(orderCancelled.wasPaid())) {
      if (!unpaidReason) {
        throw new IllegalArgumentException(
            "ORDER_CANCELLED "
                + sourceEventId
                + " has reason "
                + reason
                + " but the order was never paid");
      }
      log.info(
          "Order {} cancelled before payment ({}), no financial fact for event {}",
          orderCancelled.orderId(),
          reason,
          sourceEventId);
      return false;
    }

    if (!OrderCancelledPayload.REASON_BUYER_CANCELLED.equals(reason)) {
      throw new IllegalArgumentException(
          "ORDER_CANCELLED " + sourceEventId + " has invalid paid cancellation reason " + reason);
    }

    UUID orderId = UUID.fromString(orderCancelled.orderId());
    if (factRepository.existsByOrderIdAndFactType(
        orderId, SettlementFinancialFact.Type.ORDER_CANCELLED)) {
      log.info(
          "Order {} already has an ORDER_CANCELLED fact, skipping event {}",
          orderId,
          sourceEventId);
      return false;
    }

    if (orderCancelled.refundedAmount() + orderCancelled.retainedAmount()
        != orderCancelled.payableAmount()) {
      throw new IllegalArgumentException(
          "ORDER_CANCELLED "
              + sourceEventId
              + " refundedAmount + retainedAmount does not match payableAmount");
    }

    SettlementFinancialFact paidFact =
        factRepository
            .findByOrderIdAndFactType(orderId, SettlementFinancialFact.Type.ORDER_PAID)
            .orElseThrow(
                () ->
                    new IllegalStateException(
                        "ORDER_PAID fact not found yet for paid ORDER_CANCELLED order " + orderId));

    UUID eventId = UUID.fromString(orderCancelled.catalogEventId());
    UUID orgId =
        orderCancelled.orgId() != null
            ? UUID.fromString(orderCancelled.orgId())
            : paidFact.getOrgId();
    UUID sessionId =
        orderCancelled.sessionId() != null
            ? UUID.fromString(orderCancelled.sessionId())
            : paidFact.getSessionId();
    UUID voucherId =
        orderCancelled.voucherId() != null
            ? UUID.fromString(orderCancelled.voucherId())
            : paidFact.getVoucherId();
    UUID paymentTransactionId =
        orderCancelled.paymentTransactionId() != null
            ? UUID.fromString(orderCancelled.paymentTransactionId())
            : paidFact.getPaymentTransactionId();
    UUID orderCancellationId = parseNullableUuid(orderCancelled.orderCancellationId());
    UUID refundId = parseNullableUuid(orderCancelled.refundId());

    long platformFee =
        orderCancelled.platformFeeAmount() != null
            ? orderCancelled.platformFeeAmount()
            : paidFact.getPlatformFeeAmount();
    long gatewayPaymentFee =
        orderCancelled.gatewayPaymentFeeAmount() != null
            ? orderCancelled.gatewayPaymentFeeAmount()
            : paidFact.getGatewayPaymentFeeAmount();
    long gatewayRefundFee =
        orderCancelled.gatewayRefundFeeAmount() != null
            ? orderCancelled.gatewayRefundFeeAmount()
            : 0L;
    long totalFee = platformFee + gatewayPaymentFee + gatewayRefundFee;
    long organizerLiability = Math.max(totalFee - orderCancelled.retainedAmount(), 0L);
    String feeConfigVersion =
        orderCancelled.feeConfigVersion() != null
            ? orderCancelled.feeConfigVersion()
            : paidFact.getFeeConfigVersion();

    SettlementFinancialFact fact =
        SettlementFinancialFact.builder()
            .sourceEventId(sourceEventId)
            .factType(SettlementFinancialFact.Type.ORDER_CANCELLED)
            .eventId(eventId)
            .orgId(orgId)
            .sessionId(sessionId)
            .sessionName(paidFact.getSessionName())
            .sessionStartAt(paidFact.getSessionStartAt())
            .orderId(orderId)
            .voucherId(voucherId)
            .paymentTransactionId(paymentTransactionId)
            .orderCancellationId(orderCancellationId)
            .refundIds(refundId == null ? null : new UUID[] {refundId})
            .grossAmount(paidFact.getGrossAmount())
            .organizerDiscountAmount(paidFact.getOrganizerDiscountAmount())
            .platformDiscountAmount(paidFact.getPlatformDiscountAmount())
            .payableAmount(orderCancelled.payableAmount())
            .platformSubsidyAmount(0L)
            .platformFeeAmount(platformFee)
            .gatewayPaymentFeeAmount(gatewayPaymentFee)
            .refundedAmount(orderCancelled.refundedAmount())
            .retainedAmount(orderCancelled.retainedAmount())
            .gatewayRefundFeeAmount(gatewayRefundFee)
            .organizerLiabilityAmount(organizerLiability)
            .cancellationReasonType(reason)
            .feeConfigVersion(feeConfigVersion)
            .currency(orderCancelled.currency())
            .occurredAt(orderCancelled.cancelledAt())
            .build();
    factRepository.save(fact);

    Instant now = Instant.now(clock);
    LocalDate cancelDate = LocalDate.ofInstant(orderCancelled.cancelledAt(), ZoneOffset.UTC);
    int cancelledTickets =
        updateStatsOnBuyerCancellation(orderCancelled, eventId, sessionId, cancelDate, now);

    log.info(
        "Recorded ORDER_CANCELLED fact of order {} for event {}, refunded {}, retained {}, cancelledTickets {}",
        orderId,
        eventId,
        orderCancelled.refundedAmount(),
        orderCancelled.retainedAmount(),
        cancelledTickets);
    return true;
  }

  @Override
  @Transactional
  public boolean recordOrganizerOrderRefundCompleted(
      OrganizerOrderRefundCompletedPayload refundCompleted, UUID sourceEventId) {
    UUID orderId = UUID.fromString(refundCompleted.orderId());
    if (factRepository.existsByOrderIdAndFactType(
        orderId, SettlementFinancialFact.Type.ORGANIZER_REFUND_COMPLETED)) {
      log.info(
          "Order {} already has an ORGANIZER_REFUND_COMPLETED fact, skipping event {}",
          orderId,
          sourceEventId);
      return false;
    }

    SettlementFinancialFact paidFact =
        factRepository
            .findByOrderIdAndFactType(orderId, SettlementFinancialFact.Type.ORDER_PAID)
            .orElseThrow(
                () ->
                    new IllegalStateException(
                        "ORDER_PAID fact not found yet for ORGANIZER_ORDER_REFUND_COMPLETED order "
                            + orderId));

    UUID eventId = UUID.fromString(refundCompleted.catalogEventId());
    UUID orgId = UUID.fromString(refundCompleted.orgId());
    UUID sessionId = UUID.fromString(refundCompleted.sessionId());
    UUID[] refundIds =
        refundCompleted.refundIds().stream().map(UUID::fromString).toArray(UUID[]::new);
    long organizerLiability =
        refundCompleted.gatewayPaymentFeeAmount() + refundCompleted.gatewayRefundFeeTotalAmount();

    SettlementFinancialFact fact =
        SettlementFinancialFact.builder()
            .sourceEventId(sourceEventId)
            .factType(SettlementFinancialFact.Type.ORGANIZER_REFUND_COMPLETED)
            .eventId(eventId)
            .orgId(orgId)
            .sessionId(sessionId)
            .sessionName(paidFact.getSessionName())
            .sessionStartAt(paidFact.getSessionStartAt())
            .orderId(orderId)
            .voucherId(paidFact.getVoucherId())
            .paymentTransactionId(paidFact.getPaymentTransactionId())
            .orderCancellationId(parseNullableUuid(refundCompleted.orderCancellationId()))
            .refundRequestId(UUID.fromString(refundCompleted.refundRequestId()))
            .refundBatchId(UUID.fromString(refundCompleted.refundBatchId()))
            .refundIds(refundIds)
            .grossAmount(paidFact.getGrossAmount())
            .organizerDiscountAmount(paidFact.getOrganizerDiscountAmount())
            .platformDiscountAmount(paidFact.getPlatformDiscountAmount())
            .payableAmount(paidFact.getPayableAmount())
            .platformSubsidyAmount(0L)
            .platformFeeAmount(0L)
            .gatewayPaymentFeeAmount(refundCompleted.gatewayPaymentFeeAmount())
            .refundedAmount(refundCompleted.totalRefundedAmount())
            .retainedAmount(0L)
            .gatewayRefundFeeAmount(refundCompleted.gatewayRefundFeeTotalAmount())
            .organizerLiabilityAmount(organizerLiability)
            .refundReasonType(refundCompleted.reasonType())
            .feeConfigVersion(refundCompleted.feeConfigVersion())
            .currency(refundCompleted.currency())
            .occurredAt(refundCompleted.completedAt())
            .build();
    factRepository.save(fact);

    log.info(
        "Recorded ORGANIZER_REFUND_COMPLETED fact of order {} for event {}, liability {}",
        orderId,
        eventId,
        organizerLiability);
    return true;
  }

  private int updateSalesDailyOnOrderPaid(
      OrderPaidPayload orderPaid, UUID eventId, LocalDate salesDate, Instant now) {
    List<OrderPaidPayload.OrderPaidItemPayload> items = orderPaid.items();
    if (items == null || items.isEmpty()) {
      return 0;
    }

    Map<UUID, TicketClassAccumulator> grouped = new LinkedHashMap<>();
    int totalTickets = 0;
    for (OrderPaidPayload.OrderPaidItemPayload item : items) {
      UUID ticketClassId = UUID.fromString(item.ticketTypeId());
      TicketClassAccumulator acc =
          grouped.computeIfAbsent(ticketClassId, ignored -> new TicketClassAccumulator());
      acc.add(item.ticketTypeName(), item.quantity(), item.paidPrice());
      totalTickets += item.quantity();
    }

    for (Map.Entry<UUID, TicketClassAccumulator> entry : grouped.entrySet()) {
      TicketClassAccumulator acc = entry.getValue();
      eventSalesDailyRepository.upsertSalesDelta(
          eventId,
          entry.getKey(),
          salesDate,
          acc.ticketClassName,
          acc.quantity,
          acc.amount,
          acc.amount,
          orderPaid.currency(),
          now);
    }
    return totalTickets;
  }

  private int updateStatsOnBuyerCancellation(
      OrderCancelledPayload orderCancelled,
      UUID eventId,
      UUID sessionId,
      LocalDate cancelDate,
      Instant now) {
    List<OrderCancelledPayload.OrderCancelledItemPayload> items = orderCancelled.items();
    if (items == null || items.isEmpty()) {
      return 0;
    }

    Map<UUID, Integer> countsByClass = new LinkedHashMap<>();
    for (OrderCancelledPayload.OrderCancelledItemPayload item : items) {
      UUID ticketClassId = UUID.fromString(item.ticketTypeId());
      countsByClass.merge(ticketClassId, 1, Integer::sum);
    }

    int totalItems = items.size();
    long remainingRefund = orderCancelled.refundedAmount();
    int classIndex = 0;
    int classCount = countsByClass.size();
    for (Map.Entry<UUID, Integer> entry : countsByClass.entrySet()) {
      classIndex++;
      int qty = entry.getValue();
      long allocatedRefund =
          (classIndex == classCount)
              ? remainingRefund
              : (orderCancelled.refundedAmount() * qty) / totalItems;
      remainingRefund -= allocatedRefund;

      eventSalesDailyRepository.upsertRefundDelta(
          eventId,
          entry.getKey(),
          cancelDate,
          qty,
          allocatedRefund,
          orderCancelled.currency(),
          now);
    }

    platformDailyStatRepository.upsertRefundDelta(cancelDate, totalItems, now);
    sessionCheckinStatRepository.decrementTotalTickets(sessionId, totalItems, now);
    return totalItems;
  }

  private UUID parseNullableUuid(String raw) {
    return raw == null || raw.isBlank() ? null : UUID.fromString(raw);
  }

  private static final class TicketClassAccumulator {
    private String ticketClassName;
    private int quantity;
    private long amount;

    private void add(String name, int qty, long paidPrice) {
      if (name != null && !name.isBlank()) {
        this.ticketClassName = name;
      }
      this.quantity += qty;
      this.amount += paidPrice;
    }
  }
}
