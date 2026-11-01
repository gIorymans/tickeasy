package com.tickeasy.catalog.model.dto.event;

/** Vietnamese and English text of a response field; either side may be null if data is partial. */
public record LocalizedText(String vi, String en) {}
