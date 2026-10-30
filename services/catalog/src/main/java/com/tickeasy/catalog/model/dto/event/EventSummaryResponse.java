package com.tickeasy.catalog.model.dto.event;

import com.tickeasy.common.enums.EventStatus;
import java.util.UUID;

/** Minimal organization directory entry; does not grant event-detail access. */
public record EventSummaryResponse(
    UUID id, String slug, LocalizedText name, String bannerUrl, EventStatus status) {}
