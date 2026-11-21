package com.tickeasy.catalog.model.dto.category;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.HashSet;
import java.util.List;
import lombok.Data;

/** Every category ID, active or not, in the new display order. */
@Data
public class CategoryOrderRequest {
  @NotEmpty(message = "CATALOG_CATEGORY_ORDER_REQUIRED")
  private List<
          @NotNull(message = "CATALOG_CATEGORY_ORDER_ID_REQUIRED")
          @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CATEGORY_ID_INVALID") String>
      categoryIds;

  /** Each category appears once; checked case-insensitively like ObjectId parsing. */
  @JsonIgnore
  @AssertTrue(message = "CATALOG_CATEGORY_ORDER_DUPLICATED")
  public boolean isWithoutDuplicates() {
    if (categoryIds == null) {
      return true;
    }
    HashSet<String> seen = new HashSet<>();
    for (String id : categoryIds) {
      if (id != null && !seen.add(id.toLowerCase())) {
        return false;
      }
    }
    return true;
  }
}
