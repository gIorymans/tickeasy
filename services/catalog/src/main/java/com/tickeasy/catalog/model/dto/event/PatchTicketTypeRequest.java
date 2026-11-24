package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.Getter;

/** Fields that may be changed on a ticket type before the event's first approval. */
@Getter
public class PatchTicketTypeRequest {
  @Valid private LocalizedTextRequest name;

  @Min(value = 0, message = "CATALOG_TICKET_TYPE_PRICE_INVALID")
  private Long price;

  @Min(value = 1, message = "CATALOG_TICKET_TYPE_QUANTITY_INVALID")
  private Integer totalQuantity;

  @ValidEnum(enumClass = SeatType.class, message = "CATALOG_TICKET_TYPE_SEAT_TYPE_INVALID")
  private String seatType;

  private List<@Size(min = 1, max = 64, message = "CATALOG_TICKET_TYPE_ZONE_INVALID") String> zones;

  /** Ignored: an order is capped by the event's per-account limit. Kept for older clients. */
  private Integer maxPerOrder;

  /** Ignored: a ticket type sells within the event's sale window. Kept for older clients. */
  private Instant saleStartAt;

  /** Ignored: a ticket type sells within the event's sale window. Kept for older clients. */
  private Instant saleEndAt;

  @JsonIgnore private final Set<String> suppliedFields = new HashSet<>();

  public void setName(LocalizedTextRequest value) {
    suppliedFields.add("name");
    name = value;
  }

  public void setPrice(Long value) {
    suppliedFields.add("price");
    price = value;
  }

  public void setTotalQuantity(Integer value) {
    suppliedFields.add("totalQuantity");
    totalQuantity = value;
  }

  public void setSeatType(String value) {
    suppliedFields.add("seatType");
    seatType = value;
  }

  public void setZones(List<String> value) {
    suppliedFields.add("zones");
    zones = value;
  }

  public void setMaxPerOrder(Integer value) {
    suppliedFields.add("maxPerOrder");
    maxPerOrder = value;
  }

  public void setSaleStartAt(Instant value) {
    suppliedFields.add("saleStartAt");
    saleStartAt = value;
  }

  public void setSaleEndAt(Instant value) {
    suppliedFields.add("saleEndAt");
    saleEndAt = value;
  }

  @JsonIgnore
  @AssertTrue(message = "CATALOG_TICKET_TYPE_INPUT_INVALID")
  public boolean isValidPatch() {
    if (suppliedFields.isEmpty()) return false;
    if (suppliedFields.stream().anyMatch(field -> value(field) == null)) return false;
    return zones == null
        || (!zones.isEmpty()
            && zones.stream().noneMatch(String::isBlank)
            && new HashSet<>(zones).size() == zones.size());
  }

  private Object value(String field) {
    return switch (field) {
      case "name" -> name;
      case "price" -> price;
      case "totalQuantity" -> totalQuantity;
      case "seatType" -> seatType;
      case "zones" -> zones;
      case "maxPerOrder" -> maxPerOrder;
      case "saleStartAt" -> saleStartAt;
      case "saleEndAt" -> saleEndAt;
      default -> null;
    };
  }
}
