package com.tickeasy.catalog.model.dto.category;

import com.tickeasy.catalog.model.dto.event.LocalizedText;

/**
 * Category as seen by platform admins, including inactive ones.
 *
 * @param eventCount undeleted events of any status that belong to the category
 */
public record AdminCategoryResponse(
    String id,
    String slug,
    LocalizedText name,
    Integer displayOrder,
    boolean active,
    long eventCount) {}
