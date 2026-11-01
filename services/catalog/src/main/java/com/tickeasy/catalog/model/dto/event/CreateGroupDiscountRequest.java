package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.Data;

/** Creates the one automatic group discount allowed for a ticket type. */
@Data
public class CreateGroupDiscountRequest {
  @NotBlank(message = "CATALOG_GROUP_DISCOUNT_TICKET_TYPE_REQUIRED")
  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_GROUP_DISCOUNT_TICKET_TYPE_INVALID")
  private String ticketTypeId;

  @NotNull(message = "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_REQUIRED")
  @Min(value = 2, message = "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_INVALID")
  private Integer minQuantity;

  @NotBlank(message = "CATALOG_GROUP_DISCOUNT_TYPE_REQUIRED")
  @ValidEnum(enumClass = DiscountType.class, message = "CATALOG_GROUP_DISCOUNT_TYPE_INVALID")
  private String discountType;

  @Min(value = 1, message = "CATALOG_GROUP_DISCOUNT_RATE_INVALID")
  @Max(value = 9999, message = "CATALOG_GROUP_DISCOUNT_RATE_INVALID")
  private Integer discountRateBp;

  @Min(value = 1, message = "CATALOG_GROUP_DISCOUNT_AMOUNT_INVALID")
  private Long discountAmount;

  @JsonIgnore
  @AssertTrue(message = "CATALOG_GROUP_DISCOUNT_CONFIGURATION_INVALID")
  public boolean isConfigurationValid() {
    return switch (discountType == null ? "" : discountType) {
      case "PERCENTAGE" -> discountRateBp != null && discountAmount == null;
      case "FIXED_AMOUNT" -> discountAmount != null && discountRateBp == null;
      default -> true;
    };
  }
}
