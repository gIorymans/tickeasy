package com.tickeasy.catalog.model.dto.event;

/** Minimal public event hit used by the type-ahead field. */
public record PublicEventSuggestionResponse(String id, String slug, LocalizedText name) {}
