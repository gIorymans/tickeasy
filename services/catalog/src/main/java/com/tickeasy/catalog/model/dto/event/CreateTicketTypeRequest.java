package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import lombok.Data;

/**
 * A ticket type of a draft event. Prices are whole VND; price tiers and group discounts are added
 * through their own APIs, so the request accepts no field for them.
 */
@Data
public class CreateTicketTypeRequest {
  private static final int MAX_NAME_LENGTH = 255;

  @NotNull(message = "CATALOG_TICKET_TYPE_NAME_REQUIRED")
  @Valid
  private LocalizedTextRequest name;

  @NotNull(message = "CATALOG_TICKET_TYPE_PRICE_REQUIRED")
  @Min(value = 0, message = "CATALOG_TICKET_TYPE_PRICE_INVALID")
  private Long price;

  @NotNull(message = "CATALOG_TICKET_TYPE_QUANTITY_REQUIRED")
  @Min(value = 1, message = "CATALOG_TICKET_TYPE_QUANTITY_INVALID")
  private Integer totalQuantity;

  @NotBlank(message = "CATALOG_TICKET_TYPE_SEAT_TYPE_REQUIRED")
  @ValidEnum(enumClass = SeatType.class, message = "CATALOG_TICKET_TYPE_SEAT_TYPE_INVALID")
  private String seatType;

  @NotEmpty(message = "CATALOG_TICKET_TYPE_ZONES_REQUIRED")
  private List<
          @NotBlank(message = "CATALOG_TICKET_TYPE_ZONE_INVALID")
          @Size(max = 64, message = "CATALOG_TICKET_TYPE_ZONE_INVALID") String>
      zones;

  /**
   * Ignored: the only purchase limit is the event's per-account limit, so a ticket type caps an
   * order at its own quantity. Kept for older clients.
   */
  private Integer maxPerOrder;

  /** Ignored: a ticket type sells within the event's sale window. Kept for older clients. */
  private Instant saleStartAt;

  /** Ignored: a ticket type sells within the event's sale window. Kept for older clients. */
  private Instant saleEndAt;

  /** Missing or blank variants are reported by {@code LocalizedTextRequest}. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_TICKET_TYPE_NAME_TOO_LONG")
  public boolean isNameWithinLimit() {
    return name == null
        || (length(name.getVi()) <= MAX_NAME_LENGTH && length(name.getEn()) <= MAX_NAME_LENGTH);
  }

  private static int length(String value) {
    return value == null ? 0 : value.trim().length();
  }
}
