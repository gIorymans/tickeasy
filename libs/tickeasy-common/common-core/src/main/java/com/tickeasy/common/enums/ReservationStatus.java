package com.tickeasy.common.enums;

/**
 * Lifecycle of a reservation (temporary hold) kept in Redis before an order exists
 * (ticket-reservation-flow.md 1.2 and 1.5).
 */
public enum ReservationStatus {
  /** Seats are locked and GA stock is deducted until the hold expires. */
  HELD,
  /** The buyer released the hold before it expired; stock is back on sale. */
  RELEASED,
  /** The hold ran out of time, or its order was cancelled unpaid. */
  EXPIRED,
  /**
   * An order was created from the hold; seats and stock stay locked until the order is paid or
   * cancelled (ticket-reservation-flow.md 1.3).
   */
  ORDERED,
  /** The order of the hold was paid; its seats are sold. */
  COMPLETED
}
