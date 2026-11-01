package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import lombok.Getter;

/** Partial price-tier update; final type-dependent invariants are checked by the service. */
@Getter
public class PatchPriceTierRequest {
  @ValidEnum(enumClass = PriceTierType.class, message = "CATALOG_PRICE_TIER_TYPE_INVALID")
  private String type;

  @Min(value = 0, message = "CATALOG_PRICE_TIER_PRICE_INVALID")
  private Long price;

  private Instant startsAt;
  private Instant endsAt;

  @Min(value = 1, message = "CATALOG_PRICE_TIER_QUANTITY_INVALID")
  private Integer quantity;

  @JsonIgnore private final Set<String> suppliedFields = new HashSet<>();

  public void setType(String v) {
    suppliedFields.add("type");
    type = v;
  }

  public void setPrice(Long v) {
    suppliedFields.add("price");
    price = v;
  }

  public void setStartsAt(Instant v) {
    suppliedFields.add("startsAt");
    startsAt = v;
  }

  public void setEndsAt(Instant v) {
    suppliedFields.add("endsAt");
    endsAt = v;
  }

  public void setQuantity(Integer v) {
    suppliedFields.add("quantity");
    quantity = v;
  }

  @JsonIgnore
  @AssertTrue(message = "CATALOG_PRICE_TIER_PATCH_INVALID")
  public boolean isValidPatch() {
    return !suppliedFields.isEmpty() && suppliedFields.stream().noneMatch(f -> value(f) == null);
  }

  private Object value(String f) {
    return switch (f) {
      case "type" -> type;
      case "price" -> price;
      case "startsAt" -> startsAt;
      case "endsAt" -> endsAt;
      case "quantity" -> quantity;
      default -> null;
    };
  }
}
