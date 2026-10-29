package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.EventListResponse;
import com.tickeasy.catalog.model.dto.event.EventResponse;

/** Organization-scoped event content operations with stable Catalog business errors. */
public interface EventService {
  /** Returns a bounded page of undeleted events; status is an optional exact enum filter. */
  EventListResponse list(String organizationId, int page, int pageSize, String status);

  /** Creates an unpublished draft and registers its creator in Identity. */
  EventResponse create(String organizationId, JsonNode body);

  /** Reads an undeleted event visible to the current organization member. */
  EventResponse get(String organizationId, String eventId);

  /** Updates supplied content fields, rejecting unauthorized, reviewed or stale changes. */
  EventResponse patch(String organizationId, String eventId, JsonNode body);

  /** Soft deletes a never-approved draft, preserving its child documents for audit. */
  void delete(String organizationId, String eventId);
}
