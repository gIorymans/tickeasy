package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.CategoryResponse;
import java.util.List;

/** Provides read operations for public event categories. */
public interface CategoryService {

  /**
   * Returns active categories in their configured display order.
   *
   * @return active categories ordered by display order
   */
  List<CategoryResponse> getActiveCategories();
}
