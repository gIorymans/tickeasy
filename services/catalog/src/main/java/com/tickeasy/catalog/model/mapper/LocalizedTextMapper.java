package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.LocalizedTextRequest;
import com.tickeasy.catalog.model.entity.Category;
import org.springframework.stereotype.Component;

/** Converts the bilingual text of requests, documents and responses; null stays null. */
@Component
public class LocalizedTextMapper {

  /** Builds the stored text from a validated request. */
  public Category.LocalizedString toEntity(LocalizedTextRequest request) {
    return request == null
        ? null
        : Category.LocalizedString.builder().vi(request.getVi()).en(request.getEn()).build();
  }

  /** Same as {@link #toEntity(LocalizedTextRequest)} but trims both variants. */
  public Category.LocalizedString toTrimmedEntity(LocalizedTextRequest request) {
    return request == null
        ? null
        : Category.LocalizedString.builder()
            .vi(request.getVi().trim())
            .en(request.getEn().trim())
            .build();
  }

  /** Projects the stored text to its response form. */
  public LocalizedText toResponse(Category.LocalizedString value) {
    return value == null ? null : new LocalizedText(value.getVi(), value.getEn());
  }
}
