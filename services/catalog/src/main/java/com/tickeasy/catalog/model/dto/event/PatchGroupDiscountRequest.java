package com.tickeasy.catalog.model.dto.event;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.validation.Patterns;
import com.tickeasy.common.validation.ValidEnum;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import java.util.HashSet;
import java.util.Set;
import lombok.Getter;

/** Partial group-discount update; a new ticket type moves the discount to that type. */
@Getter
public class PatchGroupDiscountRequest {
  @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_GROUP_DISCOUNT_TICKET_TYPE_INVALID")
  private String ticketTypeId;

  @Min(value = 2, message = "CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_INVALID")
  private Integer minQuantity;

  @ValidEnum(enumClass = DiscountType.class, message = "CATALOG_GROUP_DISCOUNT_TYPE_INVALID")
  private String discountType;

  @Min(value = 1, message = "CATALOG_GROUP_DISCOUNT_RATE_INVALID")
  @Max(value = 9999, message = "CATALOG_GROUP_DISCOUNT_RATE_INVALID")
  private Integer discountRateBp;

  @Min(value = 1, message = "CATALOG_GROUP_DISCOUNT_AMOUNT_INVALID")
  private Long discountAmount;

  @JsonIgnore private final Set<String> suppliedFields = new HashSet<>();

  public void setTicketTypeId(String v) {
    suppliedFields.add("ticketTypeId");
    ticketTypeId = v;
  }

  public void setMinQuantity(Integer v) {
    suppliedFields.add("minQuantity");
    minQuantity = v;
  }

  public void setDiscountType(String v) {
    suppliedFields.add("discountType");
    discountType = v;
  }

  public void setDiscountRateBp(Integer v) {
    suppliedFields.add("discountRateBp");
    discountRateBp = v;
  }

  public void setDiscountAmount(Long v) {
    suppliedFields.add("discountAmount");
    discountAmount = v;
  }

  @JsonIgnore
  @AssertTrue(message = "CATALOG_GROUP_DISCOUNT_PATCH_INVALID")
  public boolean isValidPatch() {
    return !suppliedFields.isEmpty() && suppliedFields.stream().noneMatch(f -> value(f) == null);
  }

  private Object value(String f) {
    return switch (f) {
      case "ticketTypeId" -> ticketTypeId;
      case "minQuantity" -> minQuantity;
      case "discountType" -> discountType;
      case "discountRateBp" -> discountRateBp;
      case "discountAmount" -> discountAmount;
      default -> null;
    };
  }
}
