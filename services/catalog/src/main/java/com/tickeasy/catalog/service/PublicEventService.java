package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.PublicEventDetailResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventQuery;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionRequest;
import com.tickeasy.catalog.model.dto.event.PublicEventSuggestionResponse;
import com.tickeasy.catalog.model.dto.event.PublicEventSummaryResponse;
import com.tickeasy.common.dto.PageResponse;
import java.util.List;

/** Public, unauthenticated discovery of published events. */
public interface PublicEventService {

  /**
   * Searches published events by keyword, city, category, session dates and starting price.
   *
   * @param query raw request parameters; validated here
   * @return one zero-based page with pagination metadata
   * @throws com.tickeasy.catalog.exception.EventException if a parameter is invalid, or if the
   *     search index is unavailable
   */
  PageResponse<PublicEventSummaryResponse> list(PublicEventQuery query);

  /**
   * Suggests published upcoming events whose name matches the typed text as a prefix.
   *
   * @param keyword typed text, 2 to 100 characters after normalization
   * @param limit number of suggestions, 1 to 10
   * @throws com.tickeasy.catalog.exception.EventException if a parameter is invalid, or if the
   *     search index is unavailable
   */
  List<PublicEventSuggestionResponse> suggest(PublicEventSuggestionRequest request);

  /**
   * Lists the cities that have published upcoming events, ordered by city code.
   *
   * @throws com.tickeasy.catalog.exception.EventException if the search index is unavailable
   */
  List<PublicEventSummaryResponse.City> cities();

  /**
   * Returns the public detail of an event, served from Redis after the first read.
   *
   * @param slug event slug
   * @throws com.tickeasy.catalog.exception.EventException {@code CATALOG_EVENT_SLUG_INVALID} for a
   *     malformed slug, {@code CATALOG_EVENT_NOT_FOUND} if no public event has the slug
   */
  PublicEventDetailResponse get(String slug);
}
