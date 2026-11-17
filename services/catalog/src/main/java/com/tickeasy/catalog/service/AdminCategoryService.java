package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.category.AdminCategoryResponse;
import com.tickeasy.catalog.model.dto.category.CategoryOrderRequest;
import com.tickeasy.catalog.model.dto.category.CreateCategoryRequest;
import com.tickeasy.catalog.model.dto.category.PatchCategoryRequest;
import java.util.List;
import org.bson.types.ObjectId;

/** Platform admin management of event categories. */
public interface AdminCategoryService {

  /** Every category, active or not, in display order with its event count. */
  List<AdminCategoryResponse> list();

  /** Creates a category after the last one; generates the slug from the Vietnamese name. */
  AdminCategoryResponse create(CreateCategoryRequest request);

  /** Applies a partial update and evicts the public detail of the category's events. */
  AdminCategoryResponse patch(ObjectId categoryId, PatchCategoryRequest request);

  /** Renumbers every category in the given order inside one transaction. */
  List<AdminCategoryResponse> reorder(CategoryOrderRequest request);
}
