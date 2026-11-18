package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.service.FinancialFactService;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Writes {@code settlement_financial_facts} from Booking order events. */
@Slf4j
@Service
@RequiredArgsConstructor
public class FinancialFactServiceImpl implements FinancialFactService {

  /** Catalog sessions carry only an ordinal, so the fact names a session by its number. */
  private static final String SESSION_NAME_PREFIX = "Suất ";

  private final SettlementFinancialFactRepository factRepository;

  @Override
  @Transactional
  public boolean recordOrderPaid(OrderPaidPayload orderPaid, UUID sourceEventId) {
    UUID orderId = UUID.fromString(orderPaid.orderId());
    boolean alreadyPaid =
        factRepository.existsByOrderIdAndFactType(orderId, SettlementFinancialFact.Type.ORDER_PAID);
    if (alreadyPaid) {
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

    UUID voucherId = orderPaid.voucherId() == null ? null : UUID.fromString(orderPaid.voucherId());

    // The platform-funded discount is covered from the Tickeasy marketing budget
    // (discount-promotion-business.md 2.2); it only counts if the order is not cancelled later.
    // Fees owed by the organizer only arise from cancellations and refunds, never on payment.
    SettlementFinancialFact fact =
        SettlementFinancialFact.builder()
            .sourceEventId(sourceEventId)
            .factType(SettlementFinancialFact.Type.ORDER_PAID)
            .eventId(UUID.fromString(orderPaid.catalogEventId()))
            .orgId(UUID.fromString(orderPaid.orgId()))
            .sessionId(UUID.fromString(orderPaid.sessionId()))
            .sessionName(SESSION_NAME_PREFIX + orderPaid.sessionNo())
            .sessionStartAt(orderPaid.sessionStartAt())
            .orderId(orderId)
            .voucherId(voucherId)
            .paymentTransactionId(UUID.fromString(orderPaid.paymentTransactionId()))
            .grossAmount(orderPaid.subtotalAmount())
            .organizerDiscountAmount(orderPaid.organizerDiscountAmount())
            .platformDiscountAmount(orderPaid.platformDiscountAmount())
            .payableAmount(orderPaid.payableAmount())
            .platformSubsidyAmount(orderPaid.platformDiscountAmount())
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

    // A paid order is cancelled only by the buyer cancellation flow; its fees (refund fee,
    // liability) are not in the Sprint 2 contract yet, so the event is not recorded half-way.
    throw new IllegalStateException(
        "ORDER_CANCELLED "
            + sourceEventId
            + " of paid order "
            + orderCancelled.orderId()
            + " is not supported yet");
  }
}
