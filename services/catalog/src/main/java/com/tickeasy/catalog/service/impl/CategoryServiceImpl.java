package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.CategoryResponse;
import com.tickeasy.catalog.model.mapper.CategoryMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.service.CategoryService;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Default implementation of public category reads. */
@Service
@RequiredArgsConstructor
public class CategoryServiceImpl implements CategoryService {

  private final CategoryRepository categoryRepository;
  private final CategoryMapper categoryMapper;

  @Override
  public List<CategoryResponse> getActiveCategories() {
    return categoryRepository.findByIsActiveTrueOrderByDisplayOrderAsc().stream()
        .map(categoryMapper::toResponse)
        .toList();
  }
}
