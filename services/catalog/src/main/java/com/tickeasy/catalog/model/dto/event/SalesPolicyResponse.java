package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.catalog.model.entity.Event;

/** Sales controls of an event; a null account limit means the platform default applies. */
public record SalesPolicyResponse(
    Integer maxTicketsPerAccount, boolean waitingRoomEnabled, boolean recipientIdentityRequired) {
  /** Returns the stored policy, or the unrestricted defaults for an event never configured. */
  public static SalesPolicyResponse from(Event.SalesPolicy value) {
    return value == null
        ? new SalesPolicyResponse(null, false, false)
        : new SalesPolicyResponse(
            value.getMaxTicketsPerAccount(),
            value.isWaitingRoomEnabled(),
            value.isRecipientIdentityRequired());
  }
}
