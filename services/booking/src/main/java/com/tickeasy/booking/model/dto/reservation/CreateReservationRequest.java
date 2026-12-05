package com.tickeasy.booking.model.dto.reservation;

import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

/**
 * Seats and GA quantities to hold in one session. At least one of the two lists must have an entry;
 * session and ticket type ids are UUIDs, seat ids Catalog ObjectIds.
 */
public record CreateReservationRequest(
    @NotBlank(message = "BOOKING_SESSION_ID_INVALID")
        @Pattern(regexp = Patterns.UUID, message = "BOOKING_SESSION_ID_INVALID")
        String sessionId,
    @Size(
            max = CreateReservationRequest.MAX_TICKETS_PER_REQUEST,
            message = "BOOKING_ITEMS_TOO_MANY")
        List<
                @NotNull(message = "BOOKING_SEAT_ID_INVALID")
                @Pattern(regexp = Patterns.OBJECT_ID, message = "BOOKING_SEAT_ID_INVALID") String>
            seatIds,
    @Size(max = 10, message = "BOOKING_ITEMS_TOO_MANY")
        List<@NotNull(message = "BOOKING_TICKET_TYPE_ID_INVALID") @Valid GaItem> gaItems) {

  /**
   * Hard ceiling of seats, or tickets of one GA line, in a request: the highest per-hold limit the
   * administrator can configure. The configured limit is checked against the session.
   */
  public static final int MAX_TICKETS_PER_REQUEST = 50;

  /** Quantity of one GA ticket type. */
  public record GaItem(
      @NotNull(message = "BOOKING_TICKET_TYPE_ID_INVALID")
          @Pattern(regexp = Patterns.UUID, message = "BOOKING_TICKET_TYPE_ID_INVALID")
          String ticketTypeId,
      @NotNull(message = "BOOKING_QUANTITY_INVALID")
          @Min(value = 1, message = "BOOKING_QUANTITY_INVALID")
          @Max(value = MAX_TICKETS_PER_REQUEST, message = "BOOKING_QUANTITY_INVALID")
          Integer quantity) {}
}
