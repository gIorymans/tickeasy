package com.tickeasy.ticketing.model.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;

/**
 * QR state of a ticket and, only for {@link QrState#ACTIVE}, the key the device signs QR codes
 * with. {@code qrKey} is sensitive and must never be logged.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record QrCredentialResponse(
    String ticketId,
    QrState qrState,
    String qrKey,
    Integer stepSeconds,
    Instant validUntil,
    Instant availableAt,
    Instant checkedInAt,
    Instant serverTime) {

  /** Prevents the key from reaching logs through an accidental {@code toString()}. */
  @Override
  public String toString() {
    return "QrCredentialResponse[ticketId=" + ticketId + ", qrState=" + qrState + "]";
  }
}
