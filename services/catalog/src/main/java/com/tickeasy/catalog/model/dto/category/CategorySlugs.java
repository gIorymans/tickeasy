package com.tickeasy.catalog.model.dto.category;

/** Shape of a category slug, also accepted by the public {@code category} filter. */
public final class CategorySlugs {
  /** 1-64 lowercase letters or digits, words separated by single hyphens. */
  public static final String PATTERN = "^(?=.{1,64}$)[a-z0-9]+(-[a-z0-9]+)*$";

  public static final int MAX_LENGTH = 64;

  private CategorySlugs() {}
}
