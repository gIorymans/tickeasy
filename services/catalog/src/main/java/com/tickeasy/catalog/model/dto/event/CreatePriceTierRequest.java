package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import lombok.Data;

/** Creates a quantity-based or time-based discounted price. */
@Data
public class CreatePriceTierRequest {
  @NotBlank(message = "CATALOG_PRICE_TIER_TYPE_REQUIRED")
  @ValidEnum(enumClass = PriceTierType.class, message = "CATALOG_PRICE_TIER_TYPE_INVALID")
  private String type;

  @NotNull(message = "CATALOG_PRICE_TIER_PRICE_REQUIRED")
  @Min(value = 0, message = "CATALOG_PRICE_TIER_PRICE_INVALID")
  private Long price;

  private Instant startsAt;
  private Instant endsAt;

  @Min(value = 1, message = "CATALOG_PRICE_TIER_QUANTITY_INVALID")
  private Integer quantity;

  @JsonIgnore
  @AssertTrue(message = "CATALOG_PRICE_TIER_CONFIGURATION_INVALID")
  public boolean isConfigurationValid() {
    if (type == null) return true;
    return switch (type) {
      case "TIME" ->
          startsAt != null && endsAt != null && quantity == null && endsAt.isAfter(startsAt);
      case "QUANTITY" -> quantity != null && startsAt == null && endsAt == null;
      default -> true;
    };
  }
}
