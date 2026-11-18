package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.event.OrderCancelledPayload;
import com.tickeasy.analytics.model.dto.event.OrderPaidPayload;
import java.util.UUID;

/**
 * Records the order-level financial facts consumed from Booking into {@code
 * settlement_financial_facts} (organizer-settlement-flow.md 3), so a settlement can be calculated
 * later without calling Booking or Payment.
 */
public interface FinancialFactService {

  /**
   * Stores one immutable {@code ORDER_PAID} fact from the Booking snapshot, in the caller's
   * transaction. Does nothing when the order already has an {@code ORDER_PAID} fact, so a re-sent
   * event with a new {@code event_id} never counts the revenue twice.
   *
   * @param orderPaid validated payload of {@code ORDER_PAID}
   * @param sourceEventId {@code event_id} of the envelope, stored as {@code source_event_id}
   * @return true if the fact was stored, false if the order was already recorded as paid
   */
  boolean recordOrderPaid(OrderPaidPayload orderPaid, UUID sourceEventId);

  /**
   * Handles {@code ORDER_CANCELLED}. An order cancelled before payment ({@code PAYMENT_FAILED},
   * {@code PAYMENT_EXPIRED}) moved no money and produces no fact. A cancellation of a paid order
   * belongs to the buyer cancellation flow, which is not part of this sprint, and is rejected so
   * the message is parked in the DLT for a later replay instead of being lost.
   *
   * @param orderCancelled validated payload of {@code ORDER_CANCELLED}
   * @param sourceEventId {@code event_id} of the envelope
   * @return true if a fact was stored, false if the cancellation carries no financial effect
   */
  boolean recordOrderCancelled(OrderCancelledPayload orderCancelled, UUID sourceEventId);
}
