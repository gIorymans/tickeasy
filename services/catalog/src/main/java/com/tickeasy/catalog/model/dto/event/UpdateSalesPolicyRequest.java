package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;

/** Replaces all buyer-facing sales controls of an event. */
public record UpdateSalesPolicyRequest(
    @Min(value = 2, message = "CATALOG_SALES_POLICY_MAX_TICKETS_INVALID")
        @Max(value = 4, message = "CATALOG_SALES_POLICY_MAX_TICKETS_INVALID")
        Integer maxTicketsPerAccount,
    @NotNull(message = "CATALOG_SALES_POLICY_WAITING_ROOM_REQUIRED") Boolean waitingRoomEnabled,
    @NotNull(message = "CATALOG_SALES_POLICY_RECIPIENT_IDENTITY_REQUIRED")
        Boolean recipientIdentityRequired,
    Instant saleStartAt,
    Instant saleEndAt) {

  /** The sale window is optional, but a supplied one needs both ends in order. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_SALES_POLICY_SALE_WINDOW_INVALID")
  public boolean isSaleWindowValid() {
    if (saleStartAt == null && saleEndAt == null) {
      return true;
    }
    return saleStartAt != null && saleEndAt != null && saleEndAt.isAfter(saleStartAt);
  }
}
