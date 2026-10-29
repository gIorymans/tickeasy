package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;

/** Reads and replaces the organizer's sales controls of an event. */
public interface SalesPolicyService {
  /** Returns the policy, or unrestricted defaults when none was saved. */
  SalesPolicyResponse get(String org, String eventId);

  /** Replaces the whole policy. */
  SalesPolicyResponse put(String org, String eventId, JsonNode body);
}
