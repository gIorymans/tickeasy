package com.tickeasy.booking.model.dto.order;

import com.tickeasy.booking.model.entity.Order;
import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.validation.ValidEnum;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Query of "my orders": {@code ?page=0&size=20&status=PAID}, newest first. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ListOrdersRequest extends PageRequest {

  /** Optional status filter; null lists every status. */
  @ValidEnum(enumClass = Order.Status.class, message = "BOOKING_ORDER_STATUS_INVALID")
  private String status;

  /** The status filter, or null when none was given. */
  public Order.Status resolvedStatus() {
    return status == null ? null : Order.Status.valueOf(status);
  }
}
