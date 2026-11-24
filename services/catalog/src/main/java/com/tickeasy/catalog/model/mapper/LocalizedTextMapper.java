package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.LocalizedText;
import com.tickeasy.catalog.model.dto.event.LocalizedTextRequest;
import com.tickeasy.catalog.model.entity.Category;
import org.springframework.stereotype.Component;

/**
 * Converts the bilingual text of requests, documents and responses; null stays null. A blank
 * variant is stored as {@code null} so "not translated yet" has a single representation.
 */
@Component
public class LocalizedTextMapper {

  /** Builds the stored text from a validated request, trimming both variants. */
  public Category.LocalizedString toEntity(LocalizedTextRequest request) {
    return request == null
        ? null
        : Category.LocalizedString.builder()
            .vi(normalize(request.getVi()))
            .en(normalize(request.getEn()))
            .build();
  }

  /** Same as {@link #toEntity(LocalizedTextRequest)}; kept for callers that state the intent. */
  public Category.LocalizedString toTrimmedEntity(LocalizedTextRequest request) {
    return toEntity(request);
  }

  /** Projects the stored text to its response form. */
  public LocalizedText toResponse(Category.LocalizedString value) {
    return value == null ? null : new LocalizedText(value.getVi(), value.getEn());
  }

  /**
   * Fills a missing variant with the other one, for consumers outside Catalog (Booking, Ticketing,
   * Notification) that expect both languages.
   */
  public static LocalizedText withFallback(Category.LocalizedString value) {
    if (value == null) {
      return null;
    }
    String vi = normalize(value.getVi());
    String en = normalize(value.getEn());
    return new LocalizedText(vi != null ? vi : en, en != null ? en : vi);
  }

  private static String normalize(String value) {
    if (value == null) {
      return null;
    }
    String trimmed = value.trim();
    return trimmed.isEmpty() ? null : trimmed;
  }
}
