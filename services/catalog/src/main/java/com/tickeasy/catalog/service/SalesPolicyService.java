package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateSalesPolicyRequest;
import java.util.UUID;

/** Reads and replaces the organizer's sales controls of an event. */
public interface SalesPolicyService {
  /** Returns the policy, or unrestricted defaults when none was saved. */
  SalesPolicyResponse get(UUID organizationId, UUID actorId, UUID eventId);

  /** Replaces the whole policy. */
  SalesPolicyResponse put(
      UUID organizationId, UUID actorId, UUID eventId, UpdateSalesPolicyRequest request);
}
