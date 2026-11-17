package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.CategoryResponse;
import com.tickeasy.catalog.model.dto.category.AdminCategoryResponse;
import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.entity.Category;
import org.springframework.stereotype.Component;

/** Maps Catalog category documents to public and admin API responses. */
@Component
public class CategoryMapper {

  public CategoryResponse toResponse(Category category) {
    if (category == null) {
      return null;
    }

    return CategoryResponse.builder()
        .id(category.getId() == null ? null : category.getId().toHexString())
        .slug(category.getSlug())
        .name(toLocalizedName(category.getName()))
        .displayOrder(category.getDisplayOrder())
        .active(category.isActive())
        .build();
  }

  /** Admin view of a category with the number of undeleted events that use it. */
  public AdminCategoryResponse toAdminResponse(Category category, long eventCount) {
    LocalizedText name = null;
    if (category.getName() != null) {
      name = new LocalizedText(category.getName().getVi(), category.getName().getEn());
    }
    return new AdminCategoryResponse(
        category.getId().toHexString(),
        category.getSlug(),
        name,
        category.getDisplayOrder(),
        category.isActive(),
        eventCount);
  }

  private CategoryResponse.LocalizedName toLocalizedName(Category.LocalizedString name) {
    if (name == null) {
      return null;
    }

    return CategoryResponse.LocalizedName.builder().vi(name.getVi()).en(name.getEn()).build();
  }
}
