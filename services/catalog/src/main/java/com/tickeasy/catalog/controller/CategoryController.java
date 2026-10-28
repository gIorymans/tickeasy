package com.tickeasy.catalog.controller;

import com.tickeasy.catalog.model.dto.CategoryResponse;
import com.tickeasy.catalog.service.CategoryService;
import com.tickeasy.common.dto.ApiResponse;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Exposes public category queries for event discovery. */
@RestController
@RequestMapping("/api/v1/categories")
@RequiredArgsConstructor
public class CategoryController {

  private final CategoryService categoryService;

  /**
   * Lists active categories ordered by their configured display order.
   *
   * @return HTTP 200 with the active category list in the standard API envelope
   */
  @GetMapping
  public ResponseEntity<ApiResponse<List<CategoryResponse>>> getCategories() {
    return ResponseEntity.ok(ApiResponse.success(categoryService.getActiveCategories()));
  }
}
