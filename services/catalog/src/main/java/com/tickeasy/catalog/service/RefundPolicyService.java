package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.RefundPolicyResponse;

/** Reads and replaces the buyer cancellation refund policy of an unapproved event. */
public interface RefundPolicyService {
  /** Returns the policy, or NON_REFUNDABLE when none was saved. */
  RefundPolicyResponse get(String org, String eventId);

  /** Replaces the whole policy after checking it against the platform refund ceiling. */
  RefundPolicyResponse put(String org, String eventId, JsonNode body);
}
