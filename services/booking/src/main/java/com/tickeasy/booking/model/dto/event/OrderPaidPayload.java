package com.tickeasy.booking.model.dto.event;

import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Payload of {@code ORDER_PAID} v1 (event-contracts/schemas/order/order-paid.v1). */
public record OrderPaidPayload(
    UUID orderId,
    UUID catalogEventId,
    String eventName,
    UUID orgId,
    UUID sessionId,
    int sessionNo,
    String sessionName,
    Instant sessionStartAt,
    UUID buyerAccountId,
    Contact contact,
    UUID voucherId,
    UUID paymentTransactionId,
    long subtotalAmount,
    long organizerDiscountAmount,
    long platformDiscountAmount,
    long platformSubsidyAmount,
    long payableAmount,
    int platformFeeRateBp,
    long platformFeeAmount,
    long gatewayPaymentFeeAmount,
    String feeConfigVersion,
    String currency,
    Instant paidAt,
    List<Item> items) {

  /** Ticket recipient; PII. */
  public record Contact(String name, String email, String phone) {
    @Override
    public String toString() {
      return "Contact[redacted]";
    }
  }

  public record Item(
      UUID orderItemId,
      UUID ticketTypeId,
      String ticketTypeName,
      SeatType seatType,
      String seatId,
      String seatLabel,
      int quantity,
      long listPrice,
      long salePrice,
      long discountAllocated,
      long paidPrice,
      long platformFeeAmount) {}
}
