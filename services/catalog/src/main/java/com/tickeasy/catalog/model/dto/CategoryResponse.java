package com.tickeasy.catalog.model.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** Public representation of an event category. */
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CategoryResponse {

  private String id;
  private String slug;
  private LocalizedName name;
  private Integer displayOrder;
  private boolean isActive;

  /** Bilingual category name. */
  @Getter
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  public static class LocalizedName {

    private String vi;
    private String en;
  }
}
