package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.entity.Event;
import java.time.Instant;
import org.springframework.stereotype.Component;

/** Maps the embedded sales policy to its stable API representation. */
@Component
public class SalesPolicyMapper {
  public SalesPolicyResponse toResponse(
      Event.SalesPolicy value, Instant saleStartAt, Instant saleEndAt, int platformLimit) {
    return value == null
        ? new SalesPolicyResponse(null, false, false, saleStartAt, saleEndAt, platformLimit)
        : new SalesPolicyResponse(
            value.getMaxTicketsPerAccount(),
            value.isWaitingRoomEnabled(),
            value.isRecipientIdentityRequired(),
            saleStartAt,
            saleEndAt,
            platformLimit);
  }
}
