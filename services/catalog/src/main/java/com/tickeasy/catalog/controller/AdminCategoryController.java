package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.category.AdminCategoryResponse;
import com.tickeasy.catalog.model.dto.category.CategoryOrderRequest;
import com.tickeasy.catalog.model.dto.category.CreateCategoryRequest;
import com.tickeasy.catalog.model.dto.category.PatchCategoryRequest;
import com.tickeasy.catalog.service.AdminCategoryService;
import com.tickeasy.common.annotation.RequireRole;
import com.tickeasy.common.dto.ApiResponse;
import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.validation.Patterns;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.net.URI;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.util.UriComponentsBuilder;

/**
 * Platform admin management of event categories. Contract:
 * src/main/resources/openapi/admin-catalog-content.json.
 */
@RestController
@RequestMapping(AdminCategoryController.BASE_PATH)
@RequiredArgsConstructor
public class AdminCategoryController {
  public static final String BASE_PATH = "/api/v1/admin/categories";

  private final AdminCategoryService categories;

  /** Lists every category, active or not, in display order with its event count. */
  @GetMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<List<AdminCategoryResponse>>> list() {
    return ResponseEntity.ok(ApiResponse.success(categories.list()));
  }

  /** Creates a category at the end of the list. */
  @PostMapping
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminCategoryResponse>> create(
      @Valid @RequestBody CreateCategoryRequest request) {
    AdminCategoryResponse created = categories.create(request);
    URI location =
        UriComponentsBuilder.fromPath(BASE_PATH).pathSegment(created.id()).build().toUri();
    return ResponseEntity.created(location).body(ApiResponse.created(created));
  }

  /** Changes the name, slug or active flag of a category. */
  @PatchMapping("/{categoryId}")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<AdminCategoryResponse>> patch(
      @PathVariable @Pattern(regexp = Patterns.OBJECT_ID, message = "CATALOG_CATEGORY_ID_INVALID")
          String categoryId,
      @Valid @RequestBody PatchCategoryRequest request) {
    return ResponseEntity.ok(
        ApiResponse.success(categories.patch(new ObjectId(categoryId), request)));
  }

  /** Replaces the display order; the body must list every category exactly once. */
  @PutMapping("/order")
  @RequireRole(UserRole.PLATFORM_ADMIN)
  public ResponseEntity<ApiResponse<List<AdminCategoryResponse>>> reorder(
      @Valid @RequestBody CategoryOrderRequest request) {
    return ResponseEntity.ok(ApiResponse.success(categories.reorder(request)));
  }
}
