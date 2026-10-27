package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.CategoryResponse;
import com.tickeasy.catalog.model.entity.Category;
import org.springframework.stereotype.Component;

/** Maps Catalog category documents to public API responses. */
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
        .isActive(category.isActive())
        .build();
  }

  private CategoryResponse.LocalizedName toLocalizedName(Category.LocalizedString name) {
    if (name == null) {
      return null;
    }

    return CategoryResponse.LocalizedName.builder().vi(name.getVi()).en(name.getEn()).build();
  }
}
